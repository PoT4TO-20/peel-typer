// Behind the menus: letters and little potatoes drifting down, like the falling tiles
// behind Minesweeper's and Potato Stack's menus. Runs only while the menus are shown.

const LETTERS = 'abcdefghijklmnopqrstuvwxyzPEELTYPR';

interface Bit {
  x: number;
  y: number;
  speed: number;
  spin: number;
  angle: number;
  size: number;
  alpha: number;
  letter: string | null; // null: a potato
}

export function startFall(canvas: HTMLCanvasElement): { run(on: boolean): void } {
  const g = canvas.getContext('2d')!;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let bits: Bit[] = [];
  let frame = 0;
  let last = 0;
  let w = 0;
  let h = 0;

  const make = (top: boolean): Bit => {
    const potato = Math.random() < 0.2;
    return {
      x: Math.random() * w,
      y: top ? -40 : Math.random() * h,
      speed: 12 + Math.random() * 26,
      spin: (Math.random() - 0.5) * 0.6,
      angle: Math.random() * Math.PI * 2,
      size: potato ? 14 + Math.random() * 14 : 16 + Math.random() * 22,
      alpha: potato ? 0.3 + Math.random() * 0.25 : 0.1 + Math.random() * 0.2,
      letter: potato ? null : LETTERS[Math.floor(Math.random() * LETTERS.length)],
    };
  };

  const resize = () => {
    if (!canvas.clientWidth) return; // hidden during a run: keep what's falling
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const want = Math.round((w * h) / 26_000);
    while (bits.length < want) bits.push(make(false));
    bits.length = Math.min(bits.length, want);
  };

  const art = potatoPicture();
  const potato = (b: Bit) => g.drawImage(art, -b.size * 1.3, -b.size * 0.86, b.size * 2.6, b.size * 1.72);

  const draw = (t: number) => {
    const dt = Math.min(0.05, (t - last) / 1000 || 0);
    last = t;
    g.clearRect(0, 0, w, h);
    for (const b of bits) {
      if (!still) {
        b.y += b.speed * dt;
        b.angle += b.spin * dt;
        if (b.y > h + 40) Object.assign(b, make(true));
      }
      g.save();
      g.translate(b.x, b.y);
      g.rotate(b.angle);
      g.globalAlpha = b.alpha;
      if (b.letter) {
        g.font = `700 ${b.size}px "JetBrains Mono", monospace`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = '#ffe9c9';
        g.fillText(b.letter, 0, 0);
      } else potato(b);
      g.restore();
    }
    frame = requestAnimationFrame(draw);
  };

  new ResizeObserver(resize).observe(canvas);
  resize();
  return {
    run(on: boolean) {
      cancelAnimationFrame(frame);
      if (on) {
        last = performance.now();
        frame = requestAnimationFrame(draw);
      }
    },
  };
}

/** a small potato lit from the upper left, with a few eyes */
function potatoPicture(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 120;
  c.height = 96;
  const g = c.getContext('2d')!;
  g.beginPath();
  g.moveTo(34, 12);
  g.bezierCurveTo(62, -2, 104, 14, 113, 40);
  g.bezierCurveTo(120, 66, 94, 90, 62, 90);
  g.bezierCurveTo(28, 91, 4, 76, 6, 48);
  g.bezierCurveTo(8, 30, 18, 19, 34, 12);
  g.closePath();
  const light = g.createRadialGradient(42, 26, 4, 58, 46, 66);
  light.addColorStop(0, '#d9ab6c');
  light.addColorStop(0.45, '#a06c37');
  light.addColorStop(1, '#3b200c');
  g.fillStyle = light;
  g.fill();
  g.fillStyle = 'rgba(58, 30, 10, 0.55)';
  for (const [x, y, r] of [[44, 36, 2.6], [88, 46, 2.2], [58, 68, 2.6]]) {
    g.beginPath();
    g.ellipse(x, y, r * 1.9, r * 0.8, -0.4, 0, Math.PI * 2);
    g.fill();
  }
  return c;
}
