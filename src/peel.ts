// The potato on the worktop: 13 pictures on one sheet (public/art/peel.webp, made by
// art/kitchen.py), one stroke of the peeler apart. It only shows how far the run is.

const LAST = 12;
const el = document.querySelector<HTMLElement>('#peel')!;
let shown = -1;

/** `done`: how much of the run is over, 0 to 1. Touches the page only when the picture changes. */
export function showPeel(done: number): void {
  const n = Math.max(0, Math.min(LAST, Math.floor(done * LAST)));
  if (n === shown) return;
  shown = n;
  el.style.backgroundPosition = `${(n % 5) * 25}% ${Math.floor(n / 5) * 50}%`;
}
