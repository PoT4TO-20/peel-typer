import './style.css';
import { MAX_LOG_KEYS, MIN_ACCURACY, MODES, Typing, modePassage, replayRun, wpm, type KeyLog, type Mode } from './core';
import { startRace } from './race';
import { connectSite, scoreMessage } from './site';
import { TypingView } from './view';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const screens = ['#menu', '#play', '#result', '#lobby'] as const;
export function showScreen(id: (typeof screens)[number]): void {
  for (const s of screens) $(s).hidden = s !== id;
}

const site = connectSite();
const view = new TypingView();
const BEST_KEY = 'peel-typer-best';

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
let lastMode: Mode = 't60';

function newSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}

export function startSolo(mode: Mode): void {
  stopRace?.();
  lastMode = mode;
  const seed = newSeed();
  run = { mode, seed, typing: new Typing(modePassage(mode, seed)), startedAt: null, keys: '', times: [], samples: [], over: false };
  $('#race-head').hidden = true;
  $('#restart-btn').hidden = false;
  $('#countdown').hidden = true;
  $('#hint').textContent = 'Start typing: the clock starts with your first key.';
  $('#stat-time-label').textContent = MODES[mode].ms ? 'seconds left' : 'seconds';
  showScreen('#play');
  view.show(run.typing);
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
  $('#stat-time').textContent = String(limit ? Math.max(0, Math.ceil((limit - ms) / 1000)) : Math.floor(ms / 1000));
  $('#stat-wpm').textContent = String(ms >= 1000 ? wpm(r.typing.correct, ms) : 0);
  $('#stat-acc').textContent = `${r.typing.accuracy}%`;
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
  showResult(r, result.wpm, result.accuracy, ms);

  const note = $('#res-note');
  note.textContent = '';
  if ('problem' in checked) {
    note.textContent =
      checked.problem === 'too-even' || checked.problem === 'too-fast'
        ? 'This run doesn’t look like a person typing, so it can’t go on the leaderboard.'
        : '';
    return;
  }
  if (checked.accuracy < MIN_ACCURACY) {
    note.textContent = `Runs reach the leaderboard with ${MIN_ACCURACY}% accuracy or more.`;
  } else if (site.onSite) {
    site.postScore(scoreMessage(r.mode, checked.wpm, checked.accuracy, log));
    note.textContent = 'Sent to the leaderboard.';
  }
  saveBest(r.mode, checked.wpm);
}

function showResult(r: Run, w: number, accuracy: number, ms: number): void {
  $('#res-wpm').textContent = String(w);
  $('#res-acc').textContent = `${accuracy}% accuracy`;
  $('#res-chars').textContent = `${r.typing.correct} letters in ${(ms / 1000).toFixed(1)} s`;
  $('#res-mode').textContent = MODES[r.mode].label;
  $('#board-popup').dataset.start = MODES[r.mode].board;
  showScreen('#result');
  drawSpark(r.samples.length ? r.samples : [w]);
  $('#again-btn').focus();
}

function drawSpark(samples: number[]): void {
  const canvas = $<HTMLCanvasElement>('#spark');
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth || 600;
  const h = canvas.clientHeight || 120;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const g = canvas.getContext('2d')!;
  g.scale(dpr, dpr);
  const css = getComputedStyle(document.documentElement);
  const max = Math.max(20, ...samples) * 1.15;
  const pad = 14;
  const x = (i: number) => pad + (samples.length < 2 ? (w - 2 * pad) / 2 : (i / (samples.length - 1)) * (w - 2 * pad));
  const y = (v: number) => h - pad - (v / max) * (h - 2 * pad);
  g.strokeStyle = css.getPropertyValue('--border');
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(pad, h - pad);
  g.lineTo(w - pad, h - pad);
  g.stroke();
  g.strokeStyle = css.getPropertyValue('--accent');
  g.lineWidth = 3;
  g.lineJoin = 'round';
  g.beginPath();
  samples.forEach((v, i) => (i ? g.lineTo(x(i), y(v)) : g.moveTo(x(i), y(v))));
  if (samples.length === 1) g.arc(x(0), y(samples[0]), 2, 0, Math.PI * 2);
  g.stroke();
}

// ── Personal bests (this browser) ────────────────────────

function bests(): Partial<Record<Mode, number>> {
  try {
    return JSON.parse(localStorage.getItem(BEST_KEY) || '{}') || {};
  } catch {
    return {};
  }
}
function saveBest(mode: Mode, w: number): void {
  const b = bests();
  if ((b[mode] ?? 0) >= w) return;
  b[mode] = w;
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(b));
  } catch {
    // fine
  }
  showBests();
}
function showBests(): void {
  const b = bests();
  const parts = (Object.keys(MODES) as Mode[]).filter((m) => b[m]).map((m) => `${MODES[m].label}: ${b[m]} wpm`);
  $('#best-line').textContent = parts.length ? `Your best here: ${parts.join(' · ')}` : '';
}

// ── Menu and keys ────────────────────────────────────────

export function toMenu(): void {
  stopRace?.();
  run = null;
  view.accepting = false;
  clearInterval(ticker);
  showScreen('#menu');
  showBests();
}

for (const btn of document.querySelectorAll<HTMLButtonElement>('.mode[data-mode]')) {
  btn.addEventListener('click', () => startSolo(btn.dataset.mode as Mode));
}
$('#restart-btn').addEventListener('click', () => startSolo(lastMode));
$('#menu-btn').addEventListener('click', toMenu);
$('#again-btn').addEventListener('click', () => startSolo(lastMode));
$('#res-menu-btn').addEventListener('click', toMenu);

document.addEventListener('keydown', (e) => {
  if (document.querySelector('#board-popup:popover-open')) return;
  const playing = !$('#play').hidden;
  if (e.key === 'Tab' && playing && run) {
    e.preventDefault();
    startSolo(lastMode);
  } else if (e.key === 'Escape' && (playing || !$('#result').hidden) && run) {
    e.preventDefault();
    toMenu();
  } else if (e.key === 'Enter' && !$('#result').hidden) {
    e.preventDefault();
    startSolo(lastMode);
  }
});

// ── Online races ─────────────────────────────────────────

let stopRace: (() => void) | null = null;

void site.online.then((online) => {
  if (!online) return;
  $('#online-menu').hidden = false;
  const race = startRace(online, view, { showScreen, toMenu, stopSolo });
  stopRace = race.stop;
  $('#rated-btn').addEventListener('click', race.rated);
  $('#invite-btn').addEventListener('click', race.invite);
  if (online.linkedId) race.join(online.linkedId);
});

function stopSolo(): void {
  run = null;
  clearInterval(ticker);
}

showBests();
