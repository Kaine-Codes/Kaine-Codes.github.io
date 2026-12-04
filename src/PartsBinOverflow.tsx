import { useEffect, useRef, useState } from 'react';
import { unlockAdvancement } from './Advancements';

// ─────────────────────────────────────────────────────────────────────────────
// EASTER EGG: KONAMI CODE → "PARTS BIN OVERFLOW"
// Type ↑ ↑ ↓ ↓ ← → ← → B A anywhere. A banner says CHEAT CODE ACCEPTED, then a few hundred
// electronic components rain down with simple physics and pile up along the bottom of the screen.
// Your cursor shoves them around (flick it through the pile!) and LEDs glow when you're close.
// After LIFETIME seconds the floor opens and everything falls away. Mount <PartsBinOverflow /> once.
// The overlay never blocks clicks, so the site stays usable while it runs.
// ─────────────────────────────────────────────────────────────────────────────

const CODE = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];

// ── Tuning ──
const PART_COUNT = 150;   // how many parts fall
const SPAWN_SECONDS = 3;  // they fall in over this long
const LIFETIME = 15;      // seconds before the floor opens
const GRAVITY = 1500;     // px/s²
const PUSH_RADIUS = 110;  // cursor shove radius
const BANNER_MS = 2600;

type Kind = 'resistor' | 'cap' | 'ceramic' | 'led' | 'ic';
type Part = {
  kind: Kind; x: number; y: number; vx: number; vy: number; a: number; va: number; r: number;
  color: string; bands?: string[]; glow: number;
};

const BAND = ['#000000', '#8b4513', '#e11d48', '#f97316', '#facc15', '#16a34a', '#2563eb', '#7c3aed', '#9ca3af', '#ffffff'];
const LED_COLORS = ['#ef4444', '#22c55e', '#3b82f6', '#facc15', '#f472b6'];
const KINDS: [Kind, number][] = [['resistor', 0.36], ['led', 0.22], ['cap', 0.16], ['ceramic', 0.12], ['ic', 0.14]];

function makePart(W: number): Part {
  let roll = Math.random(), kind: Kind = 'resistor';
  for (const [k, p] of KINDS) { if ((roll -= p) <= 0) { kind = k; break; } }
  const r = kind === 'ic' ? 17 : kind === 'resistor' ? 13 : kind === 'cap' ? 12 : kind === 'led' ? 10 : 9;
  const pick = (arr: string[]) => arr[(Math.random() * arr.length) | 0];
  return {
    kind, r,
    x: 40 + Math.random() * (W - 80), y: -30 - Math.random() * 120,
    vx: (Math.random() - 0.5) * 240, vy: Math.random() * 120,
    a: Math.random() * Math.PI * 2, va: (Math.random() - 0.5) * 10,
    color: kind === 'led' ? pick(LED_COLORS) : kind === 'cap' ? pick(['#1e3a8a', '#111827', '#14532d']) : '#d6b98c',
    bands: kind === 'resistor' ? [pick(BAND.slice(1)), pick(BAND), pick(BAND.slice(0, 7)), '#d4af37'] : undefined,
    glow: 0,
  };
}

function drawPart(ctx: CanvasRenderingContext2D, p: Part) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.a);
  ctx.lineCap = 'round';
  switch (p.kind) {
    case 'resistor': {
      ctx.strokeStyle = '#a1a1aa'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(-17, 0); ctx.lineTo(17, 0); ctx.stroke();
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.roundRect(-10, -4.5, 20, 9, 4); ctx.fill();
      p.bands!.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(-7 + i * 4 + (i === 3 ? 2 : 0), -4.5, 2, 9); });
      break;
    }
    case 'cap': {
      ctx.strokeStyle = '#a1a1aa'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-3, 8); ctx.lineTo(-3, 16); ctx.moveTo(3, 8); ctx.lineTo(3, 14); ctx.stroke();
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.roundRect(-7, -11, 14, 20, 3); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillRect(3, -11, 2, 20); // the "–" stripe
      ctx.fillStyle = '#cbd5e1'; ctx.fillRect(-7, -11, 14, 3);
      break;
    }
    case 'ceramic': {
      ctx.strokeStyle = '#a1a1aa'; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.moveTo(-2.5, 4); ctx.lineTo(-2.5, 13); ctx.moveTo(2.5, 4); ctx.lineTo(2.5, 13); ctx.stroke();
      ctx.fillStyle = '#ea8a1f';
      ctx.beginPath(); ctx.ellipse(0, -1, 7, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7c2d12'; ctx.font = 'bold 6px monospace'; ctx.textAlign = 'center'; ctx.fillText('104', 0, 1);
      break;
    }
    case 'led': {
      if (p.glow > 0.02) {
        ctx.globalAlpha = 0.18 + p.glow * 0.5;
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(0, -3, 9 + p.glow * 12, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.strokeStyle = '#a1a1aa'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(-2.5, 4); ctx.lineTo(-2.5, 15); ctx.moveTo(2.5, 4); ctx.lineTo(2.5, 12); ctx.stroke();
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.moveTo(-5, 5); ctx.lineTo(-5, -4); ctx.arc(0, -4, 5, Math.PI, 0); ctx.lineTo(5, 5); ctx.closePath(); ctx.fill();
      ctx.fillRect(-6, 3, 12, 2.5);
      ctx.fillStyle = `rgba(255,255,255,${0.35 + p.glow * 0.6})`;
      ctx.beginPath(); ctx.arc(-1.5, -5, 1.8, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'ic': {
      ctx.fillStyle = '#c0c4cc';
      for (let i = 0; i < 4; i++) { ctx.fillRect(-10 + i * 6, -10, 2.5, 3); ctx.fillRect(-10 + i * 6, 7, 2.5, 3); }
      ctx.fillStyle = '#18181b';
      ctx.beginPath(); ctx.roundRect(-13, -7, 26, 14, 1.5); ctx.fill();
      ctx.fillStyle = '#3f3f46';
      ctx.beginPath(); ctx.arc(-13, 0, 2.5, -Math.PI / 2, Math.PI / 2); ctx.fill();
      ctx.fillStyle = '#a1a1aa'; ctx.font = '5px monospace'; ctx.textAlign = 'center'; ctx.fillText('NE555', 1, 2);
      break;
    }
  }
  ctx.restore();
}

export default function PartsBinOverflow() {
  const [active, setActive] = useState(false);
  const [banner, setBanner] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const running = useRef(false);

  // Listen for the code
  useEffect(() => {
    let pos = 0;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      pos = k === CODE[pos] ? pos + 1 : k === CODE[0] ? 1 : 0;
      if (pos === CODE.length) {
        pos = 0;
        if (running.current) return;
        running.current = true;
        setActive(true);
        setBanner(true);
        unlockAdvancement({ id: 'konami', title: 'Cheat Code Accepted', desc: '↑↑↓↓←→←→BA — +30 lives', icon: '/pictures/UI_Elements/piston.png' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(false), BANNER_MS);
    return () => clearTimeout(t);
  }, [banner]);

  // The physics
  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    let W = 0, H = 0;
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = window.innerWidth; H = window.innerHeight;
      canvas.width = W * dpr; canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const mouse = { x: -9999, y: -9999, vx: 0, vy: 0, t: performance.now() };
    const onMove = (e: PointerEvent) => {
      const now = performance.now(), dt = Math.max(1, now - mouse.t) / 1000;
      if (mouse.x > -9999) {
        mouse.vx = mouse.vx * 0.6 + ((e.clientX - mouse.x) / dt) * 0.4;
        mouse.vy = mouse.vy * 0.6 + ((e.clientY - mouse.y) / dt) * 0.4;
      }
      mouse.x = e.clientX; mouse.y = e.clientY; mouse.t = now;
    };

    const parts: Part[] = [];
    let spawned = 0, t = 0, floorOpen = false;
    let raf = 0, last = performance.now();

    const step = (now: number) => {
      const dt = Math.min(1 / 30, (now - last) / 1000);
      last = now; t += dt;

      // spawn over SPAWN_SECONDS
      const want = Math.min(PART_COUNT, Math.floor((t / SPAWN_SECONDS) * PART_COUNT));
      while (spawned < want) { parts.push(makePart(W)); spawned++; }
      if (t > LIFETIME) floorOpen = true;

      // mouse velocity decays when it stops moving
      if (now - mouse.t > 60) { mouse.vx *= 0.8; mouse.vy *= 0.8; }

      // integrate + cursor shove + walls/floor
      for (const p of parts) {
        p.vy += GRAVITY * dt;
        const dx = p.x - mouse.x, dy = p.y - mouse.y, d = Math.hypot(dx, dy);
        if (d < PUSH_RADIUS && d > 0.01) {
          const f = 1 - d / PUSH_RADIUS;
          p.vx += (dx / d) * f * 2600 * dt + mouse.vx * f * 0.12;
          p.vy += (dy / d) * f * 2600 * dt + mouse.vy * f * 0.12;
          p.va += (Math.random() - 0.5) * f * 30 * dt;
        }
        p.glow += ((d < 160 ? 1 - d / 160 : 0) - p.glow) * Math.min(1, dt * 10);
        p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt;
        p.vx *= 0.995; p.va *= 0.99;
        if (p.x < p.r) { p.x = p.r; p.vx = Math.abs(p.vx) * 0.5; }
        if (p.x > W - p.r) { p.x = W - p.r; p.vx = -Math.abs(p.vx) * 0.5; }
        if (!floorOpen && p.y > H - p.r) {
          p.y = H - p.r;
          if (p.vy > 0) p.vy = -p.vy * 0.3;
          p.vx *= 0.9;
          p.va = p.va * 0.8 + p.vx * 0.02; // roll along the floor
        }
      }

      // part-vs-part: push overlapping circles apart (a cheap spatial grid keeps this fast)
      const cell = 36, grid = new Map<number, number[]>();
      parts.forEach((p, i) => {
        const key = ((p.x / cell) | 0) * 10007 + ((p.y / cell) | 0);
        (grid.get(key) || grid.set(key, []).get(key)!).push(i);
      });
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i], cx = (p.x / cell) | 0, cy = (p.y / cell) | 0;
        for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) {
          const list = grid.get(gx * 10007 + gy);
          if (!list) continue;
          for (const j of list) {
            if (j <= i) continue;
            const q = parts[j];
            const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy), min = (p.r + q.r) * 0.82;
            if (d >= min || d < 0.001) continue;
            const nx = dx / d, ny = dy / d, push = (min - d) / 2;
            p.x -= nx * push; p.y -= ny * push; q.x += nx * push; q.y += ny * push;
            const rel = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny;
            if (rel < 0) {
              const imp = -rel * 0.6;
              p.vx -= nx * imp; p.vy -= ny * imp; q.vx += nx * imp; q.vy += ny * imp;
              p.va -= imp * 0.01; q.va += imp * 0.01;
            }
          }
        }
      }

      // draw
      ctx.clearRect(0, 0, W, H);
      for (const p of parts) drawPart(ctx, p);

      // done once the floor is open and everything has fallen out of view
      if (floorOpen && parts.every(p => p.y - 30 > H)) {
        running.current = false;
        setActive(false);
        return;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('resize', resize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('resize', resize);
      running.current = false;
    };
  }, [active]);

  if (!active && !banner) return null;
  return (
    <div className="fixed inset-0 z-[130] pointer-events-none select-none" aria-live="polite">
      {active && <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />}
      {banner && (
        <div className="absolute inset-x-0 top-[38%] flex flex-col items-center text-center konami-banner">
          <p className="font-minecraft text-3xl md:text-5xl text-[#ffff55] [text-shadow:4px_4px_0_#3f3f00]">CHEAT CODE ACCEPTED</p>
          <p className="mt-3 font-mono text-sm md:text-base tracking-[0.35em] text-emerald-300 [text-shadow:0_0_10px_rgba(16,185,129,0.8)]">+30 LIVES · PARTS BIN OVERFLOW</p>
          <p className="mt-2 font-mono text-[11px] tracking-[0.3em] text-white/50 uppercase">flick your cursor through the pile</p>
        </div>
      )}
    </div>
  );
}
