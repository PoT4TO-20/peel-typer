import './style.css';
import { MAX_LOG_KEYS, MIN_ACCURACY, MODES, Typing, modePassage, replayRun, wpm, type KeyLog, type Mode } from './core';
import { startFall } from './fall';
import { showPeel } from './peel';
import { startRace } from './race';
import { boardTabs, connectSite, scoreMessage, type GameBoards } from './site';
import { TypingView } from './view';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

// ── Screens: the menus (each a .screen) and the game itself ──

export type Screen = 'home' | 'solo' | 'online' | 'lobby' | 'result' | 'boards' | 'play';
let current: Screen = 'home';
const fall = startFall($<HTMLCanvasElement>('#menu-fall'));
/** which top-bar tab each screen belongs to */
const TAB_OF: Partial<Record<Screen, string>> = { solo: 'solo', result: 'solo', online: 'online', lobby: 'online', boards: 'boards' };

export function showScreen(name: Screen): void {
  current = name;
  const inMenus = name !== 'play';
  document.body.dataset.state = inMenus ? 'menu' : 'play';
  for (const s of document.querySelectorAll<HTMLElement>('#menus .screen')) s.classList.toggle('is-on', s.dataset.screen === name);
  for (const t of document.querySelectorAll<HTMLElement>('.tb-tab')) t.classList.toggle('is-on', t.dataset.tab === (TAB_OF[name] ?? (name === 'play' ? (race?.active() ? 'online' : 'solo') : '')));
  fall.run(inMenus);
  if (inMenus) $('#menus').scrollTop = 0;
  if (name === 'solo') showSolo();
  if (name === 'boards') openBoards();
}

const site = connectSite();
const view = new TypingView();
const BEST_KEY = 'peel-typer-best';
const MODE_KEY = 'peel-typer-mode';

// ── A solo run ───────────────────────────────────────────

interface Run {
  mode: Mode;
  seed: number;
  typing: Typing;
  startedAt: number | null; // performance.now() of the first key
  keys: string;
  times: number[];
  /** words a minute after each whole second */
  samples: number[];
  over: boolean;
}

let run: Run | null = null;
let ticker = 0;
let mode: Mode = (() => {
  try {
    const m = localStorage.getItem(MODE_KEY) as Mode | null;
    return m && m in MODES ? m : 't60';
  } catch {
    return 't60';
  }
})();

function newSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}

function pickMode(m: Mode): void {
  mode = m;
  try {
    localStorage.setItem(MODE_KEY, m);
  } catch {
    // fine
  }
  for (const b of document.querySelectorAll<HTMLElement>('.level[data-mode]')) b.classList.toggle('on', b.dataset.mode === m);
}

function showSolo(): void {
  pickMode(mode);
  const b = bests();
  for (const el of document.querySelectorAll<HTMLElement>('[data-best]')) {
    const m = el.dataset.best as Mode;
    el.textContent = b[m] ? `Your best: ${b[m]} wpm` : el.dataset.about ?? el.textContent ?? '';
  }
}

export function startSolo(m: Mode = mode): void {
  race?.stop();
  pickMode(m);
  const seed = newSeed();
  run = { mode: m, seed, typing: new Typing(modePassage(m, seed)), startedAt: null, keys: '', times: [], samples: [], over: false };
  document.body.dataset.race = '';
  $('#hint').dataset.tone = '';
  $('#race-head').hidden = true;
  $('#restart-btn').hidden = false;
  $('#countdown').hidden = true;
  $('#hint').textContent = 'Start typing: the clock starts with your first key.';
  $('#stat-time-label').textContent = MODES[m].ms ? 'seconds left' : 'seconds';
  showScreen('play');
  view.show(run.typing);
  showPeel(0);
  view.accepting = true;
  view.onKey = soloKey;
  updateStats();
  view.focus();
  clearInterval(ticker);
  ticker = window.setInterval(tick, 100);
}

function elapsed(r: Run, now = performance.now()): number {
  return r.startedAt === null ? 0 : now - r.startedAt;
}

function soloKey(key: string, time: number): void {
  const r = run;
  if (!r || r.over) return;
  if (r.startedAt === null) {
    r.startedAt = time;
    $('#hint').textContent = '';
  }
  const at = Math.max(0, Math.round(time - r.startedAt));
  const limit = MODES[r.mode].ms;
  if (limit !== null && at >= limit) return finish(); // too late: the run is over
  if (r.keys.length >= MAX_LOG_KEYS) return finish();
  r.keys += key;
  r.times.push(Math.max(at, r.times[r.times.length - 1] ?? 0));
  r.typing.key(key);
  if (r.typing.done) finish();
  else updateStats();
}

function tick(): void {
  const r = run;
  if (!r || r.over || r.startedAt === null) return;
  const ms = elapsed(r);
  while (r.samples.length < Math.floor(ms / 1000)) r.samples.push(wpm(r.typing.correct, (r.samples.length + 1) * 1000));
  const limit = MODES[r.mode].ms;
  if (limit !== null && ms >= limit) finish();
  else updateStats();
}

function updateStats(): void {
  const r = run;
  if (!r) return;
  const ms = elapsed(r);
  const limit = MODES[r.mode].ms;
  setText(statTime, String(limit ? Math.max(0, Math.ceil((limit - ms) / 1000)) : Math.floor(ms / 1000)));
  setText(statWpm, String(ms >= 1000 ? wpm(r.typing.correct, ms) : 0));
  setText(statAcc, `${r.typing.accuracy}%`);
  showPeel(limit ? ms / limit : r.typing.correct / r.typing.text.length);
}

const statTime = $('#stat-time');
const statWpm = $('#stat-wpm');
const statAcc = $('#stat-acc');
/** writes a number only when it's another one: this runs on every key */
function setText(el: HTMLElement, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}

function finish(): void {
  const r = run;
  if (!r || r.over) return;
  r.over = true;
  view.accepting = false;
  clearInterval(ticker);
  const log: KeyLog = { v: 1, seed: r.seed, k: r.keys, t: r.times };
  const checked = r.keys ? replayRun(r.mode, log) : { problem: 'empty' };
  const limit = MODES[r.mode].ms;
  const ms = limit ?? (r.times[r.times.length - 1] || 1);
  const result = 'problem' in checked ? { wpm: wpm(r.typing.correct, ms), accuracy: r.typing.accuracy } : checked;
  const best = bests()[r.mode] ?? 0;
  showResult(r, result.wpm, result.accuracy, ms, 'problem' in checked ? best : Math.max(best, checked.wpm), !('problem' in checked) && best > 0 && checked.wpm > best);

  const note = $('#res-note');
  note.textContent = '';
  if ('problem' in checked) {
    if (checked.problem === 'too-even' || checked.problem === 'too-fast') note.textContent = 'This run doesn’t look like a person typing, so it can’t go on the leaderboard.';
    return;
  }
  const record = checked.wpm > best && best > 0 ? 'A new best! ' : '';
  if (checked.accuracy < MIN_ACCURACY) {
    note.textContent = `${record}Runs reach the leaderboard with ${MIN_ACCURACY}% accuracy or more.`;
  } else if (site.onSite) {
    site.postScore(scoreMessage(r.mode, checked.wpm, checked.accuracy, log));
    note.textContent = `${record}Sent to the leaderboard.`;
  } else note.textContent = record;
  saveBest(r.mode, checked.wpm);
}

function showResult(r: Run, w: number, accuracy: number, ms: number, best: number, record: boolean): void {
  $('#res-wpm').textContent = String(w);
  $('#res-acc').textContent = `${accuracy}%`;
  $('#res-chars').textContent = String(r.typing.correct);
  $('#res-time').textContent = `${(ms / 1000).toFixed(1)} s`;
  $('#res-best').textContent = best ? `${best} wpm` : '–';
  $('#res-title').textContent = record ? 'New best!' : 'Result';
  $('.result').classList.toggle('record', record);
  $('#res-crumbs').textContent = `Solo › ${MODES[r.mode].label}`;
  boardStart = MODES[r.mode].board;
  showScreen('result');
  drawSpark(r.samples.length ? r.samples : [w]);
  $('#again-btn').focus();
}

function drawSpark(samples: number[]): void {
  const canvas = $<HTMLCanvasElement>('#spark');
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth || 340;
  const h = canvas.clientHeight || 110;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const g = canvas.getContext('2d')!;
  g.scale(dpr, dpr);
  const css = getComputedStyle(document.documentElement);
  const accent = css.getPropertyValue('--accent').trim() || '#ffa35c';
  const muted = css.getPropertyValue('--muted').trim() || '#b8a48c';
  // a line for every 20, 50 or 100 words a minute, with its number
  const top = Math.max(20, ...samples) * 1.12;
  const step = [10, 20, 50, 100].find((n) => top / n <= 4) ?? 100;
  const left = 40;
  const right = 14;
  const pad = 12;
  const x = (i: number) => left + (samples.length < 2 ? (w - left - right) / 2 : (i / (samples.length - 1)) * (w - left - right));
  const y = (v: number) => h - pad - (v / top) * (h - 2 * pad);
  g.font = "600 12px Onest, sans-serif";
  g.textAlign = 'right';
  g.textBaseline = 'middle';
  for (let v = 0; v <= top; v += step) {
    g.fillStyle = 'rgba(255, 226, 180, 0.12)';
    g.fillRect(left, Math.round(y(v)), w - left - right, 1);
    g.fillStyle = muted;
    g.fillText(String(v), left - 8, y(v));
  }
  // a soft fill under the line
  if (samples.length > 1) {
    const fill = g.createLinearGradient(0, pad, 0, h);
    fill.addColorStop(0, `${accent}66`);
    fill.addColorStop(1, `${accent}00`);
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(x(0), h - pad);
    samples.forEach((v, i) => g.lineTo(x(i), y(v)));
    g.lineTo(x(samples.length - 1), h - pad);
    g.fill();
  }
  g.strokeStyle = accent;
  g.lineWidth = 3;
  g.lineJoin = 'round';
  g.beginPath();
  samples.forEach((v, i) => (i ? g.lineTo(x(i), y(v)) : g.moveTo(x(i), y(v))));
  g.stroke();
  // where the run ended
  g.fillStyle = '#fff1dc';
  g.beginPath();
  g.arc(x(samples.length - 1), y(samples[samples.length - 1]), 4.5, 0, Math.PI * 2);
  g.fill();
}

// ── Personal bests (this browser) ────────────────────────

function bests(): Partial<Record<Mode, number>> {
  try {
    return JSON.parse(localStorage.getItem(BEST_KEY) || '{}') || {};
  } catch {
    return {};
  }
}
function saveBest(m: Mode, w: number): void {
  const b = bests();
  if ((b[m] ?? 0) >= w) return;
  b[m] = w;
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(b));
  } catch {
    // fine
  }
}

// ── Leaderboards (on the site) ───────────────────────────

let boards: GameBoards | null = null;
let boardStart = MODES.t60.board;
function openBoards(): void {
  if (boards) boards.open($('#board'), boardTabs(), boardStart);
}
void site.boards.then((b) => {
  boards = b;
  if (!b) return;
  $('#tab-boards').hidden = false;
  $('#home-boards').hidden = false;
});

// ── Menus, buttons and keys ──────────────────────────────

export function toMenu(screen: Screen = 'solo'): void {
  race?.stop();
  run = null;
  view.accepting = false;
  clearInterval(ticker);
  showScreen(screen);
}

for (const b of document.querySelectorAll<HTMLElement>('[data-best]')) b.dataset.about = b.textContent ?? '';
for (const btn of document.querySelectorAll<HTMLElement>('[data-tab]')) {
  btn.addEventListener('click', () => {
    if (current === 'lobby' || (current === 'play' && race?.active())) return; // finish or leave the race first
    toMenu(btn.dataset.tab as Screen);
  });
}
for (const btn of document.querySelectorAll<HTMLElement>('[data-go]')) btn.addEventListener('click', () => showScreen(btn.dataset.go as Screen));
for (const btn of document.querySelectorAll<HTMLElement>('.level[data-mode]')) {
  btn.addEventListener('click', () => pickMode(btn.dataset.mode as Mode));
  btn.addEventListener('dblclick', () => startSolo(btn.dataset.mode as Mode));
}
$('#start-btn').addEventListener('click', () => startSolo());
$('#restart-btn').addEventListener('click', () => startSolo(run?.mode ?? mode));
$('#menu-btn').addEventListener('click', () => (race?.active() ? race.leave() : toMenu()));
$('#again-btn').addEventListener('click', () => startSolo());
$('#res-menu-btn').addEventListener('click', () => toMenu('solo'));

/** the button with data-key k on the screen shown */
const keyButton = (k: string) => document.querySelector<HTMLElement>(`#menus .screen.is-on [data-key="${k}"]:not([hidden])`);

document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (current === 'play') {
    if (e.key === 'Tab' && run) {
      e.preventDefault();
      startSolo(run.mode);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      if (race?.active()) race.leave();
      else toMenu('solo');
    }
    return;
  }
  if (document.activeElement instanceof HTMLInputElement) return;
  if (current === 'boards' && boards?.key(e.key)) {
    e.preventDefault();
    return;
  }
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (k === 'Escape') {
    e.preventDefault();
    if (current === 'lobby') race?.leave();
    else if (current === 'result') toMenu('solo');
    else if (current !== 'home') showScreen('home');
  } else if (k === 'Enter') {
    if (document.activeElement instanceof HTMLButtonElement && document.activeElement.closest('.screen.is-on')) return; // the button itself
    e.preventDefault();
    if (current === 'solo' || current === 'result') startSolo();
    else if (current === 'lobby' && !$('#rematch-btn').hidden) $('#rematch-btn').click();
  } else {
    const btn = keyButton(k);
    if (btn) {
      e.preventDefault();
      btn.click();
    }
  }
});

// ── Online races ─────────────────────────────────────────

let race: ReturnType<typeof startRace> | null = null;

void site.online.then((online) => {
  if (!online) return;
  $('#tab-online').hidden = false;
  $('#home-online').hidden = false;
  race = startRace(online, view, { showScreen, toMenu, stopSolo });
  $('#rated-btn').addEventListener('click', race.rated);
  $('#invite-btn').addEventListener('click', race.invite);
  if (online.linkedId) race.join(online.linkedId);
});

// The site says "pause" when the player leaves fullscreen (the game is covered then).
// A solo run can't wait half-typed, so it starts over: the clock waits for the first key.
// An online race keeps going.
window.addEventListener('message', (event) => {
  if (event.origin !== location.origin || typeof event.data !== 'string' || !event.data.includes('"pause"')) return;
  if (current === 'play' && run && !run.over && run.startedAt !== null) startSolo(run.mode);
});

function stopSolo(): void {
  run = null;
  clearInterval(ticker);
}

showScreen('home');
