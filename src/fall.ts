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
      alpha: 0.07 + Math.random() * 0.16,
      letter: potato ? null : LETTERS[Math.floor(Math.random() * LETTERS.length)],
    };
  };

  const resize = () => {
    const dpr = window.devicePixelRatio || 1;
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const want = Math.round((w * h) / 26_000);
    while (bits.length < want) bits.push(make(false));
    bits.length = Math.min(bits.length, want);
  };

  const potato = (b: Bit) => {
    g.beginPath();
    g.ellipse(0, 0, b.size, b.size * 0.75, 0, 0, Math.PI * 2);
    g.fillStyle = '#e0b276';
    g.fill();
    g.fillStyle = '#7a4c22';
    for (const [dx, dy] of [[-0.35, -0.2], [0.3, 0.15], [-0.05, 0.35]]) {
      g.beginPath();
      g.arc(b.size * dx, b.size * dy, b.size * 0.08, 0, Math.PI * 2);
      g.fill();
    }
  };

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
        g.fillStyle = '#f3ece4';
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
