// The typing box: shows the passage, takes keys from the hidden input (so phone keyboards
// work too) and tells the game about each one. Used by solo runs and online races.

import { BACK, Typing, cleanKey } from './core';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

export interface Keyed {
  /** the key ('\b' for Backspace) and when it came (performance.now() time) */
  (key: string, time: number): void;
}

export class TypingView {
  readonly box = $<HTMLElement>('#passage-box');
  private el = $<HTMLElement>('#passage');
  private input = $<HTMLInputElement>('#keys');
  private spans: HTMLSpanElement[] = [];
  private typing: Typing | null = null;
  private shown = { len: 0, correct: 0 };
  /** where each letter's line starts: measured once per passage and window size, so a key press measures nothing */
  private tops: number[] = [];
  private line = 0;
  private scrolled = 0;
  /** while false, keys are dropped (countdown, finished) */
  accepting = false;
  onKey: Keyed = () => {};

  constructor() {
    this.box.addEventListener('mousedown', (e) => {
      e.preventDefault();
      this.focus();
    });
    this.box.addEventListener('touchend', () => this.focus());
    this.input.addEventListener('focus', () => this.box.classList.add('focused'));
    this.input.addEventListener('blur', () => this.box.classList.remove('focused'));
    // pasting or dropping text isn't typing
    for (const type of ['paste', 'drop', 'cut']) this.input.addEventListener(type, (e) => e.preventDefault());
    this.input.addEventListener('input', (e) => this.onInput(e as InputEvent));
    // the cursor always stays at the end: typing goes on from there, nowhere else
    this.input.addEventListener('keydown', (e) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key)) e.preventDefault();
    });
    // the lines break elsewhere in another width or font
    const again = () => {
      this.tops = [];
      this.paint();
    };
    new ResizeObserver(again).observe(this.el);
    document.fonts?.addEventListener('loadingdone', again);
    for (const type of ['focus', 'select', 'mouseup', 'keyup']) this.input.addEventListener(type, () => this.caretToEnd());
  }

  private caretToEnd(): void {
    const n = this.input.value.length;
    if (this.input.selectionStart !== n || this.input.selectionEnd !== n) this.input.setSelectionRange(n, n);
  }

  focus(): void {
    this.input.focus({ preventScroll: true });
  }

  /** Shows a new passage to type. */
  show(typing: Typing): void {
    this.typing = typing;
    this.el.textContent = '';
    this.spans = [...typing.text].map((ch) => {
      const s = document.createElement('span');
      s.textContent = ch;
      return s;
    });
    this.el.append(...this.spans);
    this.input.value = '';
    this.tops = [];
    this.shown = { len: 0, correct: 0 };
    this.el.scrollTop = this.scrolled = 0;
    this.paint();
  }

  private onInput(e: InputEvent): void {
    const typing = this.typing;
    const value = this.input.value;
    if (!typing) return;
    // only real typing: not a script, not a paste
    if (!e.isTrusted || !this.accepting || e.inputType === 'insertFromPaste' || e.inputType === 'insertFromDrop') {
      this.input.value = typing.typed;
      return;
    }
    const before = typing.typed;
    let same = 0;
    while (same < before.length && same < value.length && before[same] === cleanKey(value[same])) same++;
    const time = e.timeStamp || performance.now();
    for (let i = before.length; i > same; i--) this.onKey(BACK, time);
    for (const ch of value.slice(same)) {
      if (!this.accepting) break;
      this.onKey(cleanKey(ch), time);
    }
    // the box keeps exactly what counts (a key past a mistake isn't typed)
    if (this.input.value !== typing.typed && !e.isComposing) this.input.value = typing.typed;
    this.caretToEnd();
    this.paint();
  }

  /** Colours what changed since the last paint and keeps the cursor's line in view. */
  paint(): void {
    const typing = this.typing;
    if (!typing) return;
    const len = typing.typed.length;
    const correct = typing.correct;
    const from = Math.max(0, Math.min(this.shown.correct, correct, this.shown.len, len) - 1);
    const to = Math.min(this.spans.length, Math.max(this.shown.len, len) + 1);
    for (let i = from; i < to; i++) {
      const s = this.spans[i];
      s.className = i < correct ? 'ok' : i < len ? 'bad' : i === len ? 'cur' : '';
    }
    this.shown = { len, correct };
    if (!this.tops.length) this.measure();
    const top = this.tops[Math.min(len, this.spans.length - 1)];
    if (top === undefined) return;
    const want = Math.max(0, top - this.line);
    if (Math.abs(this.scrolled - want) > 2) this.el.scrollTop = this.scrolled = want;
  }

  private measure(): void {
    if (!this.el.clientHeight) return; // not on the screen: when it is, the ResizeObserver says so
    this.line = parseFloat(getComputedStyle(this.el).lineHeight) || 30;
    const start = this.spans[0]?.offsetTop ?? 0;
    this.tops = this.spans.map((s) => s.offsetTop - start);
    this.scrolled = this.el.scrollTop;
  }
}
