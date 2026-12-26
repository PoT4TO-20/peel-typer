// Online 1v1 races, through the match server (ts-chess chess/server/typer.ts; its
// messages start with "k-"). The server picks each round's passage and decides who
// finished first; this side types and reports how far it got.

import { Typing, wpm } from './core';
import { showPeel } from './peel';
import type { Online } from './site';
import type { Screen } from './main';
import type { TypingView } from './view';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
type Pair<T> = [T, T];

interface Screens {
  showScreen(name: Screen): void;
  toMenu(screen?: Screen): void;
  stopSolo(): void;
}

/** how often the game tells the server how far it got */
const SEND_MS = 150;
/** finished but the round isn't over yet: say so again this often */
const RESEND_MS = 500;

export function startRace(online: Online, view: TypingView, screens: Screens) {
  let active = false;
  let seat: 0 | 1 = 0;
  let rated = false;
  let names: Pair<string | null> = [null, null];
  let ratings: Pair<unknown> = [null, null];
  let connected: Pair<boolean> = [false, false];
  let score: Pair<number> = [0, 0];
  let round = 0;
  let typing: Typing | null = null;
  let goAt = 0; // performance.now() when typing may start
  let roundOver = true;
  let pos: Pair<number> = [0, 0];
  let sent = -1;
  let sentAt = 0;
  let poller = 0;
  let over = false;

  const other = () => (seat === 0 ? 1 : 0);
  const nameOf = (s: 0 | 1) => names[s] ?? 'Waiting…';

  function lobby(title: string, text: string, opts: { invite?: boolean; result?: boolean; rematch?: boolean } = {}): void {
    screens.showScreen('lobby');
    $('#lobby-crumbs').textContent = `Online › ${rated ? 'Ranked' : 'Casual'}`;
    $('#lobby-title').textContent = title;
    $('#lobby-text').textContent = text;
    $('.lobby').dataset.tone = opts.result ? (score[seat] > score[other()] ? 'win' : 'lose') : 'wait';
    $('#invite-box').hidden = !opts.invite;
    $('#match-result').hidden = !opts.result;
    $('#rematch-btn').hidden = !opts.rematch;
  }

  function begin(): void {
    screens.stopSolo();
    active = true;
    over = false;
    score = [0, 0];
    round = 0;
    $('#match-rating').textContent = '';
    clearInterval(poller);
    poller = window.setInterval(loop, 100);
  }

  function rated_(): void {
    begin();
    rated = true;
    online.queue({});
    lobby('Ranked race', 'Looking for an opponent…');
  }

  function invite(): void {
    begin();
    rated = false;
    online.create({});
    lobby('Race a friend', 'Send this link to a friend. The race starts when they open it.', { invite: true });
  }

  function join(id: string): void {
    begin();
    rated = false;
    online.join(id);
    lobby('Race a friend', 'Joining the race…');
  }

  function stop(): void {
    if (!active) return;
    active = false;
    clearInterval(poller);
    online.leave();
    view.accepting = false;
  }

  function leave(): void {
    stop();
    screens.toMenu('online');
  }
  $('#leave-btn').addEventListener('click', leave);
  $('#rematch-btn').addEventListener('click', () => {
    online.send(JSON.stringify({ type: 'k-rematch' }));
    $('#lobby-text').textContent = 'Waiting for the other player to say yes…';
    $('#rematch-btn').hidden = true;
  });

  // ── a round ──

  function startRound(msg: { round: number; text: string; countdownMs: number; score: Pair<number> }): void {
    round = msg.round;
    score = msg.score;
    typing = new Typing(msg.text);
    roundOver = false;
    over = false; // a rematch starts here too
    pos = [0, 0];
    sent = -1;
    goAt = performance.now() + msg.countdownMs;
    document.body.dataset.race = 'on';
    $('#hint').dataset.tone = '';
    screens.showScreen('play');
    $('#race-head').hidden = false;
    $('#restart-btn').hidden = true;
    $('#stat-time-label').textContent = 'seconds';
    $('#hint').textContent = 'Type the passage to the end before your opponent does.';
    view.show(typing);
    showPeel(0);
    view.accepting = false;
    view.onKey = (key) => {
      if (!typing || roundOver) return;
      typing.key(key);
      if (typing.done) view.accepting = false;
      report();
    };
    view.focus();
    drawHead();
  }

  function report(force = false): void {
    if (!typing || roundOver) return;
    const now = performance.now();
    const chars = typing.correct;
    if (!force && (chars === sent || now - sentAt < SEND_MS)) return;
    sent = chars;
    sentAt = now;
    online.send(JSON.stringify({ type: 'k-progress', round, chars }));
  }

  function drawHead(): void {
    $('#race-round').textContent = `Round ${round} · best of 3`;
    $('#race-score').textContent = `You ${score[seat]} – ${score[other()]} ${nameOf(other())}`;
    const len = typing?.text.length || 1;
    const mine = typing ? typing.correct : pos[seat];
    for (const s of [0, 1] as const) {
      // your lane first
      const lane = s === 0 ? seat : other();
      const chars = lane === seat ? mine : pos[lane];
      const rank = online.rankText(ratings[lane]);
      $(`#lane-name-${s}`).textContent = `${lane === seat ? 'You' : nameOf(lane)}${rank ? ` · ${rank}` : ''}${lane !== seat && !connected[lane] && names[lane] ? ' (away)' : ''}`;
      $(`#road-${s}`).style.setProperty('--at', String(Math.min(1, chars / len)));
    }
  }

  function loop(): void {
    const raw = online.poll();
    if (raw) for (const msg of JSON.parse(raw)) handle(msg);
    if (!typing || roundOver || over) return;
    const now = performance.now();
    const countdown = $('#countdown');
    if (now < goAt) {
      countdown.hidden = false;
      countdown.textContent = String(Math.ceil((goAt - now) / 1000));
      return;
    }
    if (!countdown.hidden) {
      countdown.hidden = true;
      view.accepting = !typing.done;
      view.focus();
    }
    showPeel(typing.correct / typing.text.length);
    const ms = now - goAt;
    $('#stat-time').textContent = String(Math.floor(ms / 1000));
    $('#stat-wpm').textContent = String(ms >= 1000 ? wpm(typing.correct, ms) : 0);
    $('#stat-acc').textContent = `${typing.accuracy}%`;
    report();
    if (typing.done && now - sentAt >= RESEND_MS) report(true);
    drawHead();
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function handle(msg: any): void {
    switch (msg.type) {
      case 'conn':
        if (msg.state === 'connecting' && msg.slow && document.body.dataset.state !== 'play') $('#lobby-text').textContent = 'Waking up the game server… this can take up to a minute.';
        break;
      case 'k-queued':
        $('#lobby-text').textContent = `Looking for an opponent… (${msg.searching} searching)`;
        break;
      case 'k-room':
        seat = msg.seat;
        rated = msg.rated;
        names = msg.names;
        ratings = msg.ratings;
        connected = msg.connected;
        score = msg.score;
        if (msg.phase === 'waiting') lobby(rated ? 'Ranked race' : 'Race a friend', 'Send this link to a friend. The race starts when they open it.', { invite: true });
        break;
      case 'k-presence':
        names = msg.names;
        ratings = msg.ratings;
        connected = msg.connected;
        if (document.body.dataset.state === 'play') drawHead();
        break;
      case 'k-start':
        startRound(msg);
        break;
      case 'k-pos':
        if (msg.round === round) pos = msg.pos;
        break;
      case 'k-round': {
        roundOver = true;
        view.accepting = false;
        score = msg.score;
        const won = msg.winner === seat;
        $('#hint').dataset.tone = won ? 'win' : 'lose';
        $('#hint').textContent = won ? 'You won the round! The next one starts in a moment.' : `${nameOf(other())} won the round. The next one starts in a moment.`;
        drawHead();
        break;
      }
      case 'k-over': {
        roundOver = true;
        over = true;
        view.accepting = false;
        score = msg.score;
        const won = msg.winner === seat;
        lobby(won ? 'You won!' : 'You lost', '', { result: true, rematch: true });
        $('#match-verdict').textContent = `${score[seat]} – ${score[other()]}`;
        $('#match-detail').textContent =
          msg.reason === 'left'
            ? won
              ? `${nameOf(other())} left the race.`
              : 'You left the race.'
            : won
              ? `You beat ${nameOf(other())}.`
              : `${nameOf(other())} won this time.`;
        break;
      }
      case 'k-ratings':
        $('#match-rating').textContent = online.rankChange(msg.change?.[seat]);
        break;
      case 'k-rematch':
        if (msg.by !== seat) $('#lobby-text').textContent = `${nameOf(other())} wants a rematch.`;
        break;
      case 'k-error':
        if (msg.fatal) {
          active = false;
          clearInterval(poller);
          lobby('Online', msg.message);
        } else console.warn('Peel Typer server:', msg.message);
        break;
    }
  }

  return { rated: rated_, invite, join, stop, leave, active: () => active && !over };
}
