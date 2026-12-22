import { describe, expect, it } from 'vitest';
import {
  BACK,
  MAX_KEYS_PER_SECOND,
  MAX_WRONG,
  MODES,
  SENTENCES,
  Typing,
  modePassage,
  passage,
  random,
  replayRun,
  timingProblem,
  wpm,
  type KeyLog,
  type Mode,
} from '../src/core';

/** A person: gaps around `gap` ms, spread out like real typing. */
function personTimes(n: number, gap: number, seed = 1): number[] {
  const next = random(seed);
  const t = [0];
  for (let i = 1; i < n; i++) t.push(t[i - 1] + Math.max(25, Math.round(gap * (0.45 + next() * 1.1))));
  return t;
}

/** Types `text` perfectly with person-like timing; stops before `ms` when given. */
function typeText(text: string, gap: number, ms: number | null = null, seed = 1): { k: string; t: number[] } {
  const t = personTimes(text.length, gap, seed);
  let n = text.length;
  if (ms !== null) n = t.findIndex((v) => v >= ms) === -1 ? n : t.findIndex((v) => v >= ms);
  return { k: text.slice(0, n), t: t.slice(0, n) };
}

describe('sentences', () => {
  it('are plain keyboard text, never say spud or tater, and are all different', () => {
    for (const s of SENTENCES) {
      expect(s).toMatch(/^[A-Za-z0-9 ,.'!?-]+$/);
      expect(s).not.toMatch(/spud|tater/i);
      expect(s).toBe(s.trim());
    }
    expect(new Set(SENTENCES).size).toBe(SENTENCES.length);
    expect(SENTENCES.length).toBeGreaterThanOrEqual(150);
  });
});

describe('passages', () => {
  it('are the same for the same seed and long enough', () => {
    expect(passage(42, 300)).toBe(passage(42, 300));
    expect(passage(42, 300)).not.toBe(passage(43, 300));
    for (const m of Object.keys(MODES) as Mode[]) expect(modePassage(m, 7).length).toBeGreaterThanOrEqual(MODES[m].minChars);
  });

  it('use each sentence once before any repeats', () => {
    const full = SENTENCES.join(' ').length;
    const p = passage(5, full);
    expect(SENTENCES.every((s) => p.includes(s))).toBe(true);
    expect(p.length).toBe(full);
  });
});

describe('typing', () => {
  it('counts right keys and the typed text', () => {
    const t = new Typing('a potato');
    for (const ch of 'a potato') t.key(ch);
    expect(t.done).toBe(true);
    expect(t.accuracy).toBe(100);
    expect(t.correct).toBe(8);
  });

  it('needs mistakes fixed with Backspace', () => {
    const t = new Typing('potato');
    for (const ch of 'pot') t.key(ch);
    t.key('x'); // wrong
    expect(t.correct).toBe(3);
    t.key('a'); // typed after the mistake: still not right
    expect(t.correct).toBe(3);
    t.key(BACK);
    t.key(BACK);
    for (const ch of 'ato') t.key(ch);
    expect(t.done).toBe(true);
    expect(t.keys).toBe(8);
    expect(t.goodKeys).toBe(6);
    expect(t.accuracy).toBe(75);
  });

  it('stops taking letters far past a mistake', () => {
    const t = new Typing('potato salad with chives');
    t.key('x');
    for (let i = 0; i < 20; i++) t.key('y');
    expect(t.typed.length).toBe(MAX_WRONG);
    expect(t.keys).toBe(21);
  });

  it('words a minute: five letters a word', () => {
    expect(wpm(250, 60_000)).toBe(50);
    expect(wpm(250, 30_000)).toBe(100);
  });
});

describe('checking a run', () => {
  it('a person typing 60 seconds at about 70 wpm counts, with the same numbers', () => {
    const seed = 1234;
    const text = modePassage('t60', seed);
    const { k, t } = typeText(text, 170, 60_000);
    const r = replayRun('t60', { v: 1, seed, k, t } satisfies KeyLog);
    expect(r).not.toHaveProperty('problem');
    const typing = new Typing(text);
    for (const ch of k) typing.key(ch);
    expect(r).toEqual({ wpm: wpm(typing.correct, 60_000), accuracy: 100, ms: 60_000 });
    expect((r as { wpm: number }).wpm).toBeGreaterThan(55);
    expect((r as { wpm: number }).wpm).toBeLessThan(90);
  });

  it('a Sack run must be finished, and its time is the last key', () => {
    const seed = 9;
    const text = modePassage('sack', seed);
    const { k, t } = typeText(text, 150);
    const r = replayRun('sack', { v: 1, seed, k, t });
    expect(r).toEqual({ wpm: wpm(text.length, t[t.length - 1]), accuracy: 100, ms: t[t.length - 1] });
    expect(replayRun('sack', { v: 1, seed, k: k.slice(0, -1), t: t.slice(0, -1) })).toEqual({ problem: 'unfinished' });
  });

  it('turns down another passage, keys after the time, and broken logs', () => {
    const text = modePassage('t30', 1);
    const { k, t } = typeText(text, 160, 30_000);
    const ok = replayRun('t30', { v: 1, seed: 1, k, t }) as { wpm: number };
    // the same keys on another seed's passage: mostly wrong
    const other = replayRun('t30', { v: 1, seed: 2, k, t }) as { wpm: number };
    expect(other.wpm).toBeLessThan(ok.wpm / 4);
    expect(replayRun('t30', { v: 1, seed: 1, k: k + 'a', t: [...t, 30_000] })).toEqual({ problem: 'late-key' });
    expect(replayRun('t30', { v: 1, seed: 1, k, t: t.slice(1) })).toEqual({ problem: 'format' });
    expect(replayRun('t30', { v: 1, seed: 1, k, t: [...t].reverse() })).toEqual({ problem: 'format' });
    expect(replayRun('t30', null)).toEqual({ problem: 'format' });
  });

  it('a macro typing too fast is turned down', () => {
    const seed = 3;
    const text = modePassage('t30', seed);
    const t = Array.from({ length: 900 }, (_, i) => Math.round(i * 33 * (0.6 + ((i * 7919) % 100) / 125)));
    t.sort((a, b) => a - b);
    t[0] = 0;
    const k = text.slice(0, t.filter((v) => v < 30_000).length);
    const r = replayRun('t30', { v: 1, seed, k, t: t.slice(0, k.length) });
    expect(r).toHaveProperty('problem');
  });

  it('a macro typing evenly is turned down, even at a human speed', () => {
    const seed = 4;
    const text = modePassage('t30', seed);
    const next = random(8);
    const t = [0];
    while (t.length < 400) t.push(t[t.length - 1] + Math.round(150 * (0.9 + next() * 0.2))); // ±10%
    const n = t.filter((v) => v < 30_000).length;
    expect(replayRun('t30', { v: 1, seed, k: text.slice(0, n), t: t.slice(0, n) })).toEqual({ problem: 'too-even' });
  });

  it('timing: bursts up to the limit are fine', () => {
    const burst = Array.from({ length: MAX_KEYS_PER_SECOND }, (_, i) => i * 38 + (i % 3) * 5);
    expect(timingProblem(burst)).toBeNull();
    expect(timingProblem([...burst, burst[burst.length - 1] + 10])).toBe('too-fast');
  });
});
