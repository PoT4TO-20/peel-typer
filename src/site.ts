// The portfolio site (demo-site), when the game runs inside it: sends finished runs to its
// leaderboards (with their key log, which the site checks), shows those leaderboards in the
// game, and loads the online match code it shares with the other games. On its own
// (npm run dev, or opened directly) none of this does anything.

import { MODES, type KeyLog, type Mode } from './core';

export interface GameBoards {
  available: boolean;
  open(el: HTMLElement, tabs: { label: string; id: string; shared?: boolean }[], start?: string): void;
  key(k: string): boolean;
}

/** What games/shared/online.js puts on window (the server's messages start with "k-"). */
export interface Online {
  linkedId: string | null;
  mobile: boolean;
  create(options?: object): void;
  join(id: string): void;
  queue(options?: object): void;
  send(json: string): void;
  leave(): void;
  poll(): string;
  rankText(r: unknown): string;
  rankChange(c: unknown): string;
}

/** The site's page around the game, or null when there is none. */
export function sitePage(): Window | null {
  try {
    if (window.parent !== window && window.parent.location.origin === location.origin) return window.parent;
  } catch {
    // embedded on another site
  }
  return null;
}

/** Phones and tablets have their own boards, so they don't race keyboards. */
export const touchScreen = () => matchMedia('(pointer: coarse)').matches;

/** The leaderboard a run goes on: "typer-60", or "typer-60-mobile" on a touch screen. */
export const boardOf = (mode: Mode) => MODES[mode].board + (touchScreen() ? '-mobile' : '');

/** The message for the site (src/components/GamePlayer.jsx): the run, and its key log for the check. */
export function scoreMessage(mode: Mode, wpm: number, accuracy: number, log: KeyLog): string {
  return JSON.stringify({ type: 'score', board: boardOf(mode), value: wpm, extra: { acc: accuracy }, replay: log });
}

function loadScript(src: string, prefix?: string, data: Record<string, string> = {}): Promise<boolean> {
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = src;
    if (prefix) script.dataset.prefix = prefix;
    Object.assign(script.dataset, data);
    script.addEventListener('load', () => resolve(true));
    script.addEventListener('error', () => resolve(false));
    document.head.appendChild(script);
  });
}

export interface Site {
  onSite: boolean;
  postScore(message: string): void;
  /** the site's leaderboard screen (games/shared/boards.js), once loaded; null without the site */
  boards: Promise<GameBoards | null>;
  /** the online code, once it's loaded (null when there's no site) */
  online: Promise<Online | null>;
}

/** The leaderboard tabs: one per mode. */
export const boardTabs = () => (Object.keys(MODES) as Mode[]).map((m) => ({ label: MODES[m].label, id: MODES[m].board }));

export function connectSite(): Site {
  const page = sitePage();
  const post = (message: string) => page?.postMessage(message, location.origin);
  if (!page) return { onSite: false, postScore: () => {}, boards: Promise.resolve(null), online: Promise.resolve(null) };

  // the site's potato emoji, like the other games
  const font = document.createElement('link');
  font.rel = 'stylesheet';
  font.href = '../shared/emoji.css';
  document.head.appendChild(font);
  // at Christmas, snow behind the menus, as in the other games
  void loadScript('../shared/season.js', undefined, { into: '#menus', after: '#menu-fall' });

  const boards = loadScript('../shared/boards.js').then((ok) => {
    const b = (window as unknown as { gameBoards?: GameBoards }).gameBoards;
    return ok && b?.available ? b : null;
  });
  // the shared online code: the same connection, tickets and reconnecting as Minesweeper's races
  const online = loadScript('../shared/online.js', 'k').then((ok) => (ok ? ((window as unknown as { online?: Online }).online ?? null) : null));
  return { onSite: true, postScore: post, boards, online };
}
