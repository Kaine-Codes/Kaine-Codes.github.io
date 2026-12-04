import React, { useRef, useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import RedstoneDustBackground from './RedstoneDustBackground';
import CircuitBackground from './CircuitBackground';
import rawLayout from './trailLayoutData.ts';
import { unlockAdvancement } from './Advancements';

// ── PATH SMOOTHING ────────────────────────────────────────────────────────────
// The layout editor exports each road as a chain of cubic curves, but it doesn't guarantee that
// neighbouring curves leave a joint in the same direction — e.g. the red road had a 15° kink right
// at the experiences→projects boundary (y=2200). This straightens every joint (keeps all points and
// handle lengths, only lines the two handles up), and makes each fork road leave the junction in the
// exact direction the red road arrives, so the split looks like one road branching, not a corner.
type V2 = [number, number];
function parseCubic(d: string): { start: V2; segs: [V2, V2, V2][] } {
  const n = (d.match(/-?\d*\.?\d+/g) || []).map(Number);
  const segs: [V2, V2, V2][] = [];
  for (let i = 2; i + 5 < n.length; i += 6) segs.push([[n[i], n[i + 1]], [n[i + 2], n[i + 3]], [n[i + 4], n[i + 5]]]);
  return { start: [n[0], n[1]], segs };
}
const r1 = (v: number) => Math.round(v * 10) / 10;
function smoothPath(d: string, startDir?: V2): { d: string; endDir: V2 } {
  const { start, segs } = parseCubic(d);
  for (let k = 0; k < segs.length - 1; k++) {
    const P = segs[k][2], a = segs[k][1], b = segs[k + 1][0];
    const li = Math.hypot(P[0] - a[0], P[1] - a[1]), lo = Math.hypot(b[0] - P[0], b[1] - P[1]);
    if (li < 1e-6 || lo < 1e-6) continue;
    let tx = (P[0] - a[0]) / li + (b[0] - P[0]) / lo, ty = (P[1] - a[1]) / li + (b[1] - P[1]) / lo;
    const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    segs[k][1] = [P[0] - tx * li, P[1] - ty * li];
    segs[k + 1][0] = [P[0] + tx * lo, P[1] + ty * lo];
  }
  if (startDir && segs.length) {
    const c = segs[0][0], l = Math.hypot(c[0] - start[0], c[1] - start[1]);
    segs[0][0] = [start[0] + startDir[0] * l, start[1] + startDir[1] * l];
  }
  const last = segs[segs.length - 1];
  const el = Math.hypot(last[2][0] - last[1][0], last[2][1] - last[1][1]) || 1;
  const endDir: V2 = [(last[2][0] - last[1][0]) / el, (last[2][1] - last[1][1]) / el];
  const out = `M${start[0]} ${start[1]} ` + segs.map(s => `C${s.map(p => `${r1(p[0])} ${r1(p[1])}`).join(' ')}`).join(' ');
  return { d: out, endDir };
}
const layoutData = (() => {
  const roads = JSON.parse(JSON.stringify(rawLayout.roads)) as typeof rawLayout.roads;
  const exp = smoothPath(roads.exp.svgPath);
  roads.exp.svgPath = exp.d;
  roads.stub.svgPath = smoothPath(roads.stub.svgPath).d;
  for (const k of ['Embedded', 'VLSI', 'All'] as const) roads[k].svgPath = smoothPath(roads[k].svgPath, exp.endDir).d;
  return { ...rawLayout, roads };
})();

// ─────────────────────────────────────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────────────────────────────────────

type Img = string | { src: string; fit: 'cover' | 'contain' };
export type TrailItem = {
  title: string;
  sub: string;
  desc: string;
  details: string;
  images: Img[];
  img?: string;
  id?: string;
  tags?: string[];
  isFavorite?: boolean;
  isWIP?: boolean;
  highlight?: string;
  // Which fork road a NEW project joins when it has no hand-placed card: 'Embedded' | 'VLSI'.
  // (Every project also appears on the ALL road.)
  track?: 'Embedded' | 'VLSI';
};

type Theme = 'modern' | 'minecraft';
type OpenFn = (item: TrailItem, theme: Theme) => void;

type Props = {
  experiences: TrailItem[];
  projects: TrailItem[];
  onOpen: OpenFn;
};

type RoadKey = 'Embedded' | 'All' | 'VLSI';
type ExpCardData = { x: number; y: number; title: string; index: number; item: TrailItem; auto: boolean; along: number; level: number };
// t = how far along its road the card sits (0 = fork junction, 1 = end of the road)
type ProjCardData = { x: number; y: number; id?: string; title: string; index: number; item: TrailItem; auto: boolean; t: number };

// ── ROADS DEFINITION FOR PROJECTS FORK ─────────────────────────────────────────
// One button per road. `key` is the road's name inside trailLayoutData.ts.
// Which projects sit on a road comes from the layout's hand-placed cards,
// plus any NEW project is placed automatically (see AUTO-PLACEMENT below).
const ROADS: { name: string; key: RoadKey }[] = [
  { name: 'Embedded', key: 'Embedded' },
  { name: 'ALL', key: 'All' },
  { name: 'VLSI', key: 'VLSI' },
];

// Below this width the big hand-drawn trail is replaced by a vertical trail
// (at 390px wide the 1400-unit stage shrank cards to ~100px, which was unreadable).
const DESKTOP_QUERY = '(min-width: 1024px)';

function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatches(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return matches;
}

// ── LIGHT-UP HELPERS ──────────────────────────────────────────────────────────
// Turns a road's svgPath into a list of (y, distance-along-road) samples, so we can
// ask: "how much of this road is above the light-up line?"
type Profile = { xs: number[]; ys: number[]; ss: number[]; total: number };
function buildProfile(d: string): Profile {
  const n = (d.match(/-?\d*\.?\d+/g) || []).map(Number);
  let px = n[0], py0 = n[1];
  const xs = [px], ys = [py0], ss = [0];
  let total = 0;
  for (let i = 2; i + 5 < n.length; i += 6) {
    const [x1, y1, x2, y2, x3, y3] = n.slice(i, i + 6);
    const x0 = px, y0 = py0;
    for (let k = 1; k <= 40; k++) {
      const t = k / 40, u = 1 - t;
      const x = u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3;
      const y = u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3;
      total += Math.hypot(x - px, y - py0);
      px = x; py0 = y;
      xs.push(x); ys.push(y); ss.push(total);
    }
  }
  return { xs, ys, ss, total };
}

// 0..1 = how much of the road is lit when the light-up line is at height litY.
// The road lights from its start until it first dips below the line, so roads that
// wind back upward still light in the right order.
function litFraction(p: Profile, litY: number): number {
  if (p.ys[0] > litY) return 0;
  for (let i = 1; i < p.ys.length; i++) {
    if (p.ys[i] > litY) {
      const t = (litY - p.ys[i - 1]) / (p.ys[i] - p.ys[i - 1]);
      return (p.ss[i - 1] + t * (p.ss[i] - p.ss[i - 1])) / p.total;
    }
  }
  return 1;
}

// ── AUTO-PLACEMENT ────────────────────────────────────────────────────────────
// For cards that have no hand-placed position: put each one ON the road, at the spot
// that is farthest from every card already there (so new cards fill the biggest gaps).
type Pt = { x: number; y: number };
function autoPlace(
  p: Profile, existing: Pt[], n: number,
  b: { minX: number; maxX: number; minY: number; maxY: number }, w: number, h: number,
): Pt[] {
  let cands: Pt[] = [];
  for (let i = 0; i < p.ys.length; i += 3) {
    const c = { x: p.xs[i], y: p.ys[i] };
    if (c.x >= b.minX && c.x <= b.maxX && c.y >= b.minY && c.y <= b.maxY) cands.push(c);
  }
  if (!cands.length) cands = p.ys.map((y, i) => ({ x: p.xs[i], y }));
  const taken = [...existing];
  const out: Pt[] = [];
  for (let k = 0; k < n; k++) {
    let best: Pt | null = null, bestD = -1;
    for (const c of cands) {
      let d = taken.length ? Infinity : 0;
      for (const t of taken) d = Math.min(d, Math.hypot((c.x - t.x) / w, (c.y - t.y) / h));
      if (d > bestD) { bestD = d; best = c; }
    }
    if (!best) break;
    out.push(best); taken.push(best);
  }
  return out;
}

// ── RED → GREEN BLEND ─────────────────────────────────────────────────────────
// Where the sections meet, the road changes from redstone to circuit board. It used to be dithered
// with random pixels, which left green specks in the red road and looked noisy. Now it's a smooth
// "heat" fade: red → orange → amber → yellow-green → green, done with two soft masks inside the band.
const BLEND_HALF_HEIGHT = 220; // band reaches this far above AND below the section boundary
// Soft glow around the lit road. The blur filter looks best but is very expensive to redraw while scrolling,
// so by default we fake it with two wide see-through strokes. Set true to use the original blur.
const USE_BLUR_GLOW = false;
// smoothstep-shaped fade 1 → 0 (as gradient stops), so the colour change has no visible start/end line
const FADE_STOPS = [[0, 1], [0.2, 0.9], [0.4, 0.65], [0.6, 0.35], [0.8, 0.1], [1, 0]] as const;

// Background seam between the sections: the brown dirt eases out over a tall stretch (it used to be a
// short 160px linear fade), and the projects grid eases in below the boundary instead of starting on a line.
const JUNCTION_FADE: React.CSSProperties = {
  height: 360,
  background: 'linear-gradient(to bottom, rgba(17,17,17,0) 0%, rgba(17,17,17,0.18) 30%, rgba(17,17,17,0.55) 60%, rgba(17,17,17,0.88) 85%, #111111 100%)',
};
const JUNCTION_FADE_IN: React.CSSProperties = {
  maskImage: 'linear-gradient(to bottom, transparent 0px, rgba(0,0,0,0.4) 120px, #000 320px)',
  WebkitMaskImage: 'linear-gradient(to bottom, transparent 0px, rgba(0,0,0,0.4) 120px, #000 320px)',
};

// ── ARC-LENGTH HELPER (used to number experiences in trail order) ─────────────
function arcPos(p: Profile, pt: { x: number; y: number }): number {
  let best = 0, bd = Infinity;
  for (let i = 0; i < p.xs.length; i++) {
    const d = Math.hypot(p.xs[i] - pt.x, p.ys[i] - pt.y);
    if (d < bd) { bd = d; best = i; }
  }
  return p.ss[best];
}

// SVG props that draw only the first `f` (0..1) of a road. Hidden at 0 so no stray dot appears.
const dash = (f: number) => ({
  pathLength: 1,
  strokeDasharray: `${f} 2`,
  strokeOpacity: f > 0.001 ? 1 : 0,
});

// ── ROAD-EXTEND ANIMATION ─────────────────────────────────────────────────────
// When a different road is picked, the new road "builds itself" out of the fork junction
// and its project cards pop in as the road reaches them. ROAD_GROW_MS = how long that takes.
const ROAD_GROW_MS = 1100;

const isTypingTarget = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

const jumpToExperience = (level: number) =>
  document.getElementById(`exp-card-${level}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });

const ADV_TRAIL = { id: 'exp-trail', title: 'Redstone Runner', desc: 'Lit the whole experience trail', icon: '/pictures/UI_Elements/redstone.png' };
const ADV_FORK = { id: 'fork', title: 'Fork in the Road', desc: 'Took a different project road', icon: '/pictures/UI_Elements/comparator.png' };

// ── FLOATING DECORATIONS ─────────────────────────────────────────────────────
const BOTTLE_SRC = '/pictures/UI_Elements/experience.gif';
const CHIP_SRC = '/pictures/UI_Elements/robott.png';

// Bottle o' Enchanting (Experiences heading): bobs up/down, sways left/right, and flips now and then,
// accompanied by authentic Minecraft potion swirl particles, XP orbs, and enchantment table runes floating up.
const FLIP_EVERY = 6;
const BOTTLE_LIFT = 30;

const POTION_PARTICLES = [
  { x: -16, y: 12, size: 5, color: '#a6ff54', glow: '#55ff55', delay: 0.0, dur: 2.8, dx: -14, type: 'orb' },
  { x: 14, y: 18, size: 4, color: '#ffe838', glow: '#ffff55', delay: 0.5, dur: 3.1, dx: 14, type: 'orb' },
  { x: -6, y: -6, size: 7, color: '#38ffdc', glow: '#00ffff', delay: 1.1, dur: 2.9, dx: -8, type: 'rune', char: 'ᔑ' },
  { x: 18, y: -2, size: 5, color: '#c084fc', glow: '#d946ef', delay: 1.6, dur: 3.4, dx: 12, type: 'orb' },
  { x: -20, y: 22, size: 4, color: '#ffe838', glow: '#ffff55', delay: 2.2, dur: 3.0, dx: -16, type: 'orb' },
  { x: 6, y: 14, size: 7, color: '#a6ff54', glow: '#55ff55', delay: 2.7, dur: 2.7, dx: 10, type: 'rune', char: '✦' },
  { x: -2, y: 28, size: 5, color: '#34d399', glow: '#10b981', delay: 3.3, dur: 3.3, dx: -6, type: 'orb' },
  { x: 16, y: 32, size: 4, color: '#f472b6', glow: '#ec4899', delay: 3.8, dur: 3.1, dx: 16, type: 'orb' },
  { x: -12, y: 2, size: 7, color: '#ffe838', glow: '#ffff55', delay: 4.4, dur: 2.9, dx: -12, type: 'rune', char: 'ᦔ' },
  { x: 8, y: -12, size: 5, color: '#a6ff54', glow: '#55ff55', delay: 5.0, dur: 3.2, dx: 8, type: 'orb' },
];

const EnchantBottle = () => (
  <div aria-hidden className="hidden md:flex self-end shrink-0 pointer-events-none" style={{ perspective: 600, marginBottom: BOTTLE_LIFT }}>
    <style>{`
      @keyframes mc-potion-rise {
        0% {
          transform: translate(0, 0) scale(0.4) rotate(0deg);
          opacity: 0;
        }
        15% {
          opacity: 0.95;
          transform: translate(calc(var(--pdx) * 0.4), -18px) scale(1) rotate(45deg);
        }
        50% {
          opacity: 1;
          transform: translate(calc(var(--pdx) * -0.6), -45px) scale(1.15) rotate(90deg);
        }
        85% {
          opacity: 0.75;
          transform: translate(calc(var(--pdx) * 0.8), -72px) scale(0.85) rotate(135deg);
        }
        100% {
          transform: translate(var(--pdx), -95px) scale(0.2) rotate(180deg);
          opacity: 0;
        }
      }
    `}</style>
    <motion.div animate={{ y: [-10, 8, -10] }} transition={{ duration: 6.4, repeat: Infinity, ease: 'easeInOut' }}>
      <motion.div className="relative" animate={{ x: [-9, 9, -9], rotate: [-5, 10, -5] }} transition={{ duration: 4.6, repeat: Infinity, ease: 'easeInOut' }}>

        {/* Floating Potion Particles & XP Orbs */}
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
          {POTION_PARTICLES.map((p, i) => (
            <div
              key={`potion-particle-${i}`}
              style={{
                position: 'absolute',
                left: `calc(50% + ${p.x}px)`,
                top: `calc(50% + ${p.y}px)`,
                ['--pdx' as any]: `${p.dx}px`,
                animation: `mc-potion-rise ${p.dur}s infinite ease-out`,
                animationDelay: `${p.delay}s`,
                pointerEvents: 'none',
              }}
            >
              {p.type === 'orb' ? (
                <div
                  style={{
                    width: p.size,
                    height: p.size,
                    background: p.color,
                    boxShadow: `0 0 6px ${p.glow}, 0 0 2px #fff`,
                    transform: 'rotate(45deg)',
                    imageRendering: 'pixelated',
                  }}
                />
              ) : (
                <span
                  style={{
                    fontSize: `${p.size * 2}px`,
                    color: p.color,
                    textShadow: `0 0 8px ${p.glow}`,
                    fontFamily: 'monospace',
                    fontWeight: 'bold',
                    lineHeight: 1,
                    display: 'block',
                    userSelect: 'none',
                  }}
                >
                  {p.char}
                </span>
              )}
            </div>
          ))}
        </div>

        {/* The Enchantment Bottle Image */}
        <motion.img
          src={BOTTLE_SRC}
          alt=""
          draggable={false}
          className="relative z-10 w-20 md:w-22 pointer-events-none"
          style={{ imageRendering: 'pixelated', filter: 'drop-shadow(0 0 12px rgba(160,255,120,0.45))' }}
          animate={{ rotateY: [0, 0, 360] }}
          transition={{ duration: FLIP_EVERY, times: [0, 0.9, 1], repeat: Infinity, ease: 'easeInOut' }}
        />
      </motion.div>
    </motion.div>
  </div>
);

// Robot (Projects heading): floats with animated sparks firing simultaneously from BOTH ears.
const ROBOT_LOOP = 4.2;
const ROBOT_SPARK_LEFT_AT = { l: 0, t: 65 };
const ROBOT_SPARK_RIGHT_AT = { l: 100, t: 50 };
const ROBOT_FALL = 60;
const ROBOT_LIFT = 8;

const ROBOT_SPARKS_LEFT = [
  { dx: -46, up: -26, d: 0 },
  { dx: -28, up: -36, d: 0.02 },
  { dx: -10, up: -30, d: 0.01 },
  { dx: -18, up: -34, d: 0.03 },
  { dx: -38, up: -24, d: 0.015 },
  { dx: -46, up: -30, d: 0.025 },
  { dx: -38, up: -14, d: 0.035 },
  { dx: -26, up: -16, d: 0.005 },
];

const ROBOT_SPARKS_RIGHT = [
  { dx: 40, up: -26, d: 0 },
  { dx: 22, up: -36, d: 0.02 },
  { dx: 4, up: -30, d: 0.01 },
  { dx: 12, up: -34, d: 0.03 },
  { dx: 32, up: -24, d: 0.015 },
  { dx: 40, up: -30, d: 0.025 },
  { dx: 32, up: -14, d: 0.035 },
  { dx: 20, up: -16, d: 0.005 },
];

const EarSparks = ({ at, sparks }: { at: { l: number; t: number }; sparks: { dx: number; up: number; d: number }[] }) => (
  <div style={{ position: 'absolute', left: `${at.l}%`, top: `${at.t}%`, width: 0, height: 0 }}>
    <div style={{
      position: 'absolute', left: -14, top: -14, width: 28, height: 28, borderRadius: '50%',
      background: 'radial-gradient(circle, rgba(210,246,255,0.95) 0%, rgba(56,189,248,0.5) 45%, transparent 70%)',
      animation: `robot-flash ${ROBOT_LOOP}s infinite`,
    }} />
    {sparks.map((sp, i) => (
      <div key={i} style={{
        position: 'absolute', left: 0, top: 0,
        ['--dx' as any]: `${sp.dx}px`,
        animation: `robot-spark-x ${ROBOT_LOOP}s infinite`,
        animationDelay: `${sp.d}s`,
      }}>
        <div style={{
          width: 3, height: 3, marginLeft: -1, marginTop: -1,
          background: i % 3 === 0 ? '#e0faff' : i % 3 === 1 ? '#54d7ff' : '#2aa9e0',
          boxShadow: '0 0 4px rgba(84,215,255,0.9)',
          ['--up' as any]: `${sp.up}px`,
          ['--fall' as any]: `${ROBOT_FALL}px`,
          animation: `robot-spark-y ${ROBOT_LOOP}s infinite`,
          animationDelay: `${sp.d}s`,
        }} />
      </div>
    ))}
  </div>
);

const FloatingChip = () => (
  <div aria-hidden className="hidden md:block self-end shrink-0 pointer-events-none" style={{ marginBottom: ROBOT_LIFT }}>
    <style>{`
      /* BOTH EARS SPARK SIMULTANEOUSLY */
      @keyframes robot-spark-x {
        0%        { transform: translateX(0); animation-timing-function: ease-out; }
        32%, 100% { transform: translateX(var(--dx)); }
      }
      @keyframes robot-spark-y {
        0%        { transform: translateY(0); opacity: 0; animation-timing-function: ease-out; }
        2%        { opacity: 1; }
        9%        { transform: translateY(var(--up)); opacity: 1; animation-timing-function: ease-in; }
        32%       { transform: translateY(var(--fall)); opacity: 1; }
        40%, 100% { transform: translateY(var(--fall)); opacity: 0; }
      }
      @keyframes robot-flash {
        0%        { opacity: 1; transform: scale(0.4); }
        6%        { opacity: 1; transform: scale(1); }
        14%, 100% { opacity: 0; transform: scale(1.6); }
      }
    `}</style>
    <motion.div animate={{ y: [-10, 8, -10] }} transition={{ duration: 6.4, repeat: Infinity, ease: 'easeInOut' }}>
      <motion.div className="relative" animate={{ x: [-9, 9, -9], rotate: [-5, 10, -5] }} transition={{ duration: 4.6, repeat: Infinity, ease: 'easeInOut' }}>
        <img
          src={CHIP_SRC}
          alt=""
          draggable={false}
          className="block w-27 pointer-events-none"
          style={{ filter: 'drop-shadow(0 0 10px rgba(16,185,129,0.35))' }}
        />
        <EarSparks at={ROBOT_SPARK_LEFT_AT} sparks={ROBOT_SPARKS_LEFT} />
        <EarSparks at={ROBOT_SPARK_RIGHT_AT} sparks={ROBOT_SPARKS_RIGHT} />
      </motion.div>
    </motion.div>
  </div>
);

// ── MINECRAFT HOTBAR ─────────────────────────────────────────────────────────
// Replaces the 5 plain white squares next to the Experiences heading. One slot per experience
// (showing its icon), the selected slot follows how far down the red trail you've scrolled,
// clicking a slot (or pressing 1–9 while in this section) jumps to that card.
// The selected slot follows the mouse: hovering a slot (or an experience card) selects it, like
// scrolling through a real hotbar, and it STAYS on the last one hovered after the mouse leaves.
// Scrolling far enough to light up a different experience moves it again (last action wins).
type HoverFn = (level: number | null) => void;
const Hotbar = ({ cards, selected, onHover }: { cards: { item: TrailItem; level: number }[]; selected: number; onHover: HoverFn }) => (
  <div className="relative flex p-[3px] bg-black/55 border-2 border-[#0d0d0d] shadow-[0_6px_0_rgba(0,0,0,0.35)] pointer-events-auto" role="toolbar" aria-label="Jump to an experience">
    {cards.map((c, i) => {
      const on = i === selected;
      return (
        <button
          key={c.level}
          type="button"
          onMouseEnter={() => onHover(c.level)}
          onFocus={() => onHover(c.level)}
          onClick={() => jumpToExperience(c.level)}
          aria-label={`Jump to ${c.item.title}`}
          className={`group relative w-11 h-11 md:w-12 md:h-12 flex items-center justify-center border-2 transition-transform duration-150 cursor-pointer outline-none ${on
            ? 'border-white z-10 scale-110 bg-white/15 shadow-[0_0_0_2px_#000,0_0_14px_rgba(255,255,255,0.25)]'
            : 'border-[#5b5b5b] bg-[#8b8b8b]/15 hover:bg-white/10 focus-visible:border-white'
            }`}
        >
          {c.item.img
            ? <img src={c.item.img} alt="" draggable={false} className="w-7 h-7 md:w-8 md:h-8 object-contain" style={{ imageRendering: 'pixelated' }} />
            : <span className="w-5 h-5 bg-emerald-500" />}
          <span className="absolute bottom-0 right-0.5 text-[10px] leading-none text-white font-minecraft [text-shadow:1px_1px_0_#3f3f3f]">{i + 1}</span>
          {/* Minecraft-style item tooltip */}
          <span className="pointer-events-none absolute bottom-full mb-3 left-1/2 -translate-x-1/2 whitespace-nowrap px-2.5 py-1.5 bg-[#100010]/95 border-2 border-[#2d0a5e] font-minecraft text-left opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity z-30">
            <span className="block text-white text-xs">{c.item.title}</span>
            <span className="block text-[#a8a8a8] text-[10px]">{c.item.sub}</span>
          </span>
        </button>
      );
    })}
  </div>
);

// ── HEADINGS + ROAD PICKER (shared by the desktop and mobile layouts) ─────────
const ExperiencesHeading = ({ hotbar }: { hotbar: React.ReactNode }) => (
  <motion.div initial={{ opacity: 0, y: -20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="flex flex-col md:flex-row justify-between items-center md:items-end gap-8 pointer-events-auto max-w-7xl mx-auto">
    <div className="flex items-center gap-6">
      <div>
        <h2 className="text-5xl md:text-7xl font-black uppercase tracking-tighter text-[#10b981] mb-2 leading-none font-minecraft [text-shadow:4px_4px_0px_rgba(0,0,0,0.4)]">
          Experiences
        </h2>
        <p className="text-stone-400 text-[12px] tracking-widest uppercase font-minecraft">
          Enchantment_Lvl XXX // Professional_Experience
        </p>
      </div>
      <EnchantBottle />
    </div>
    {hotbar}
  </motion.div>
);

const ProjectsHeading = () => (
  <motion.div initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} className="flex flex-col md:flex-row justify-between items-start md:items-end border-b border-white/10 pb-10 pointer-events-auto max-w-7xl mx-auto">
    <div className="flex items-end gap-6">
      <div className="space-y-4">
        <span className="text-[10px] uppercase tracking-[0.4em] text-emerald-500/40 font-bold block">
          SECTION_03 // HardWare_ARCH
        </span>
        <h2 className="text-5xl md:text-7xl font-black uppercase tracking-tighter text-white">
          Project Schematics
        </h2>
      </div>
      <FloatingChip />
    </div>
  </motion.div>
);

const RoadPicker = ({ sel, onSelect, counts }: { sel: number; onSelect: (i: number) => void; counts: number[] }) => (
  <div className="bg-black/85 border border-emerald-500/30 rounded-2xl p-3 md:p-4 shadow-[0_0_30px_rgba(16,185,129,0.15)] flex flex-col items-center gap-3">
    <span className="text-[10px] font-mono uppercase tracking-[0.35em] text-emerald-500/50">// choose_your_road</span>
    <div className="flex flex-wrap gap-2 md:gap-3 justify-center" role="tablist" aria-label="Project roads">
      {ROADS.map((r, i) => {
        const on = sel === i;
        return (
          <button
            key={r.name}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onSelect(i)}
            className={`px-4 md:px-5 py-2.5 rounded-xl border font-mono text-sm uppercase tracking-wider transition-all cursor-pointer flex items-center gap-2 ${on
              ? 'bg-emerald-500 text-slate-950 border-emerald-300 font-black shadow-[0_0_20px_rgba(16,185,129,0.5)] scale-105'
              : 'bg-black/60 text-emerald-400/80 border-emerald-500/30 hover:border-emerald-400 hover:text-white hover:bg-emerald-950/40'
              }`}
          >
            <span className={`w-2 h-2 rounded-full ${on ? 'bg-emerald-950' : 'bg-emerald-500 animate-pulse'}`} />
            <span>{r.name}</span>
            <span className="text-xs opacity-70 font-normal">({counts[i]})</span>
          </button>
        );
      })}
    </div>
  </div>
);

// ── CARDS ─────────────────────────────────────────────────────────────────────
// Separate memoised components so scrolling (which changes the light-up line constantly) does not
// re-render every card. Each card only re-renders when its own `isLit` flips.
// Cards are keyboard-accessible: Tab to focus, Enter/Space to open.
const keyOpen = (open: () => void) => (e: React.KeyboardEvent) => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
};

// FIX: the card used to have two competing `shadow-[...]` classes (bevel + glow), so whichever
// Tailwind emitted last won and the bevel disappeared when lit. Each state now has ONE combined shadow.
const EXP_SHADOW_LIT = 'shadow-[inset_4px_4px_0px_0px_rgba(255,255,255,0.06),inset_-4px_-4px_0px_0px_rgba(0,0,0,0.5),0_0_28px_rgba(239,68,68,0.3),0_15px_30px_rgba(0,0,0,0.6)]';
const EXP_SHADOW_DIM = 'shadow-[inset_4px_4px_0px_0px_rgba(255,255,255,0.06),inset_-4px_-4px_0px_0px_rgba(0,0,0,0.5),0_15px_30px_rgba(0,0,0,0.6)]';

const ExpCardBody = React.memo(function ExpCardBody({ it, level, isLit, onOpen }: { it: TrailItem; level: number; isLit: boolean; onOpen: OpenFn }) {
  const open = () => onOpen(it, 'minecraft');
  return (
    <motion.div
      role="button"
      tabIndex={0}
      aria-label={`Open ${it.title}`}
      onKeyDown={keyOpen(open)}
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: false, amount: 0.2 }}
      whileHover={{ scale: 1.05, y: -4, transition: { duration: 0.2 } }}
      onClick={open}
      className={`w-full p-5 md:p-6 border-4 border-slate-900 flex flex-col sm:flex-row gap-5 items-center sm:items-start group transition-colors cursor-pointer outline-none focus-visible:ring-4 focus-visible:ring-emerald-400/70 ${isLit
        ? `bg-[#3d2b1f] hover:bg-[#523d2d] ${EXP_SHADOW_LIT}`
        : `bg-[#332217] hover:bg-[#3d2b1f] opacity-85 ${EXP_SHADOW_DIM}`
        }`}
    >
      <div className="shrink-0 w-[64px] h-[64px] bg-slate-900/40 border-4 border-slate-900 flex items-center justify-center p-2 shadow-inner">
        {it.img ? (
          <img src={it.img} alt="" loading="lazy" className="w-full h-full object-contain -mt-[2px] group-hover:scale-110 transition-transform" style={{ imageRendering: 'pixelated' }} />
        ) : (
          <div className="w-8 h-8 bg-emerald-500 rounded-sm" />
        )}
      </div>
      <div className="text-center sm:text-left flex-1 min-w-0">
        <h3 className="text-xl md:text-2xl font-bold mb-1 text-white uppercase font-minecraft leading-tight group-hover:text-emerald-300 transition-colors">
          {it.title}
        </h3>
        <p className="text-[#10b981] text-xs md:text-sm mb-3 uppercase tracking-[0.2em] font-minecraft">
          {it.sub}
        </p>
        <p className="text-stone-300 text-xs md:text-sm leading-relaxed font-sans font-medium mb-3 line-clamp-4">
          {it.desc}
        </p>
        <div className="flex items-center justify-between pt-2 border-t border-black/30">
          <p className="text-white/25 text-[10px] md:text-xs uppercase tracking-widest group-hover:text-emerald-400/80 transition-colors">
            Click to expand →
          </p>
          <span className={`text-[10px] font-minecraft ${isLit ? 'text-[#ffff55]' : 'text-stone-400'}`}>
            [LEVEL {level + 1}]
          </span>
        </div>
      </div>
    </motion.div>
  );
});

const ProjCardBody = React.memo(function ProjCardBody({ it, isLit, onOpen }: { it: TrailItem; isLit: boolean; onOpen: OpenFn }) {
  const open = () => onOpen(it, 'modern');
  return (
    <motion.div
      role="button"
      tabIndex={0}
      aria-label={`Open ${it.title}`}
      onKeyDown={keyOpen(open)}
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: false, amount: 0.2 }}
      whileHover={{ scale: 1.05, y: -4, transition: { duration: 0.2 } }}
      onClick={open}
      className={`group border bg-black/85 p-6 hover:bg-black/90 transition-colors relative overflow-hidden cursor-pointer rounded-lg outline-none focus-visible:ring-4 focus-visible:ring-emerald-400/60 ${isLit
        ? it.isFavorite
          ? 'border-emerald-400/80 hover:border-emerald-300 shadow-[0_0_30px_rgba(16,185,129,0.35)]'
          : 'border-emerald-500/50 hover:border-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.15)]'
        : 'border-emerald-500/20 opacity-80'
        }`}
    >
      <div className="absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-emerald-500/40 group-hover:border-emerald-400 transition-colors" />
      <div className="absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-emerald-500/40 group-hover:border-emerald-400 transition-colors" />
      {/* scanline sweep on hover — a little "oscilloscope" touch */}
      <div className="pointer-events-none absolute inset-x-0 -top-1/2 h-1/2 bg-gradient-to-b from-transparent via-emerald-400/10 to-transparent opacity-0 group-hover:opacity-100 group-hover:translate-y-[300%] transition-all duration-700 ease-out" />
      {it.isWIP && (
        <div className="absolute top-4 right-4 bg-amber-500/20 border border-amber-500/60 px-3 py-1 rounded-lg">
          <span className="text-amber-400 text-xs font-bold uppercase tracking-wider">WIP</span>
        </div>
      )}
      <p className={`text-[10px] font-mono uppercase tracking-[0.3em] text-emerald-500/50 ${it.isWIP ? 'pr-16' : ''}`}>{it.sub}</p>
      {/* pr-16 keeps long titles from running under the WIP badge */}
      <h3 className={`text-2xl font-bold uppercase mb-4 text-white group-hover:text-emerald-400 transition-colors tracking-tight font-sans mt-2 ${it.isWIP ? 'pr-16' : ''}`}>
        {it.title}
      </h3>
      <p className="text-emerald-500/70 text-sm mb-6 leading-relaxed font-sans font-medium line-clamp-3">
        {it.desc}
      </p>
      {it.tags && it.tags.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-6">
          {it.tags.map((tag: string) => (
            <span key={tag} className="text-[10px] px-2.5 py-1 border border-emerald-500/30 bg-emerald-950/40 text-emerald-400/80 uppercase font-mono font-bold rounded">
              {tag}
            </span>
          ))}
        </div>
      )}
      <div className="flex items-center justify-between pt-2 border-t border-emerald-500/20 text-[11px] font-mono">
        <p className="text-white/20 uppercase tracking-widest group-hover:text-emerald-400/60 transition-colors">
          Click to expand →
        </p>
        {it.isFavorite && (
          <span className="text-amber-400 font-bold text-lg leading-none" title="Favourite">★</span>
        )}
      </div>
    </motion.div>
  );
});

// Positioned wrappers used by the desktop stage.
type PosProps = { left: string; top: string; width: string; isLit: boolean; onOpen: OpenFn };

const ExpCard = React.memo(function ExpCard({ s, left, top, width, isLit, onOpen, onHover }: PosProps & { s: ExpCardData; onHover: HoverFn }) {
  return (
    <div
      id={`exp-card-${s.level}`}
      className="absolute -translate-x-1/2 -translate-y-1/2 z-30 pointer-events-auto"
      style={{ left, top, width }}
      onMouseEnter={() => onHover(s.level)}
    >
      <ExpCardBody it={s.item} level={s.level} isLit={isLit} onOpen={onOpen} />
    </div>
  );
});

const ProjCard = React.memo(function ProjCard({ s, left, top, width, isLit, shown, onOpen }: PosProps & { s: ProjCardData; shown: boolean }) {
  return (
    <div
      className="absolute z-30 pointer-events-auto transition-[opacity,transform] duration-300 ease-out"
      style={{
        left, top, width,
        opacity: shown ? 1 : 0,
        transform: `translate(-50%, -50%) scale(${shown ? 1 : 0.85})`,
        pointerEvents: shown ? 'auto' : 'none',
      }}
    >
      <ProjCardBody it={s.item} isLit={isLit} onOpen={onOpen} />
    </div>
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// MAIN COMPONENT
// Works out WHERE every card sits (shared by both layouts), then renders either the
// big hand-drawn desktop trail or the vertical mobile/tablet trail.
// ─────────────────────────────────────────────────────────────────────────────
export default function TrailSection({ experiences, projects, onOpen }: Props) {
  const [sel, setSel] = useState<number>(1);
  const isDesktop = useMediaQuery(DESKTOP_QUERY);

  const { stage, sections, cardSize, roads, forkJunction } = layoutData;
  const W = stage.width;

  const profiles = useMemo(() => {
    const out: Record<string, Profile> = {};
    ['exp', 'stub', 'Embedded', 'VLSI', 'All'].forEach(k => { out[k] = buildProfile((roads as any)[k].svgPath); });
    return out;
  }, []);

  // ── CARD POSITIONS (hand-placed from the layout + auto-placed for anything new) ──
  const { expCards, projByRoad } = useMemo(() => {
    const ew = cardSize.experience.w, eh = cardSize.experience.h;
    const pw = cardSize.project.w, ph = cardSize.project.h;

    // Experiences: layout cards map by ORDER; extra experiences are auto-placed on the exp road.
    const handExp = roads.exp.cards.slice(0, experiences.length).map((c, i) => ({ x: c.x, y: c.y, title: c.title, index: i, item: experiences[i], auto: false }));
    const extraExp = experiences.slice(handExp.length);
    const autoExp = autoPlace(
      profiles.exp, handExp, extraExp.length,
      { minX: ew / 2 + 10, maxX: W - ew / 2 - 10, minY: sections.experiencesHeadingHeight + eh / 2, maxY: sections.projectsSectionStartsAtY - eh / 2 - 20 },
      ew, eh,
    ).map((pt, k) => ({ x: pt.x, y: pt.y, title: extraExp[k].title, index: handExp.length + k, item: extraExp[k], auto: true }));
    // Number cards in TRAIL order (top of the red road → fork), so [LEVEL n] always reads
    // in the order a visitor walks the road, even when new cards land in gaps.
    const expCards: ExpCardData[] = [...handExp, ...autoExp]
      .map(c => ({ ...c, along: arcPos(profiles.exp, c) }))
      .sort((a, b) => a.along - b.along)
      .map((c, level) => ({ ...c, level }));
    // Heads-up in the console if the red road is too full and cards start overlapping.
    for (let i = 0; i < expCards.length; i++) for (let j = i + 1; j < expCards.length; j++) {
      if (Math.abs(expCards[i].x - expCards[j].x) < ew * 0.9 && Math.abs(expCards[i].y - expCards[j].y) < eh * 0.9) {
        console.warn(`[TrailSection] Experience cards "${expCards[i].title}" and "${expCards[j].title}" overlap.`);
      }
    }

    // Projects: hand-placed cards map by id; projects with no card on a road are auto-placed on it.
    const projByRoad = {} as Record<RoadKey, ProjCardData[]>;
    ROADS.forEach(({ key }) => {
      const hand = ((roads as any)[key].cards as any[])
        .map((c, i) => ({ x: c.x, y: c.y, id: c.id, title: c.title, index: i, item: projects.find(p => p.id === c.id)!, auto: false }))
        .filter(c => c.item);
      const have = new Set(hand.map(c => c.id));
      const todo = projects.filter(p => p.id && !have.has(p.id) && (key === 'All' || p.track === key));
      const prof = profiles[key];
      const auto = autoPlace(
        prof, hand, todo.length,
        { minX: pw / 2 + 10, maxX: W - pw / 2 - 10, minY: forkJunction[1] + 80, maxY: prof.ys[prof.ys.length - 1] - 200 },
        pw, ph,
      ).map((pt, k) => ({ x: pt.x, y: pt.y, id: todo[k].id, title: todo[k].title, index: hand.length + k, item: todo[k], auto: true }));
      projByRoad[key] = [...hand, ...auto].map(c => ({ ...c, t: arcPos(prof, c) / prof.total }));
    });
    return { expCards, projByRoad };
  }, [experiences, projects]);

  const counts = ROADS.map(r => projByRoad[r.key].length);
  const pickRoad = (i: number) => {
    if (i !== sel) unlockAdvancement(ADV_FORK);
    setSel(i);
  };

  // Hotbar keys: pressing 1–9 while the Experiences section fills the middle of the screen jumps to that card.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return;
      if (document.querySelector('[role="dialog"]')) return;
      const n = Number(e.key);
      if (!Number.isInteger(n) || n < 1 || n > expCards.length) return;
      const r = document.getElementById('experience')?.getBoundingClientRect();
      if (!r || r.top > window.innerHeight * 0.5 || r.bottom < window.innerHeight * 0.5) return;
      jumpToExperience(expCards[n - 1].level);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expCards]);

  // Which experience the mouse is over (hotbar slot or card), or null.
  const [hover, setHover] = useState<number | null>(null);

  const shared = { expCards, projByRoad, sel, onSelect: pickRoad, counts, onOpen, hover, onHover: setHover };
  return isDesktop
    ? <DesktopTrail {...shared} profiles={profiles} />
    : <MobileTrail {...shared} />;
}

type LayoutProps = {
  expCards: ExpCardData[];
  projByRoad: Record<RoadKey, ProjCardData[]>;
  sel: number;
  onSelect: (i: number) => void;
  counts: number[];
  onOpen: OpenFn;
  hover: number | null;
  onHover: HoverFn;
};

// ─────────────────────────────────────────────────────────────────────────────
// DESKTOP: the hand-drawn winding trail (from the layout editor)
// ─────────────────────────────────────────────────────────────────────────────
function DesktopTrail({ expCards, projByRoad, sel, onSelect, counts, onOpen, hover, onHover, profiles }: LayoutProps & { profiles: Record<string, Profile> }) {
  const { stage, sections, road, cardSize, roads } = layoutData;
  const W = stage.width;
  const H = stage.height;

  // ── LIGHT-UP LINE ──
  // litY = the height (in stage units) of the light-up line. Roads and cards above it are lit.
  // The line sits lightUpLinePercentOfScreen % of the way down the screen.
  const wrapRef = useRef<HTMLDivElement>(null);
  const [litY, setLitY] = useState(0);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      if (!wrapRef.current) return;
      const rect = wrapRef.current.getBoundingClientRect();
      const lineOnScreen = window.innerHeight * (road.lightUpLinePercentOfScreen / 100);
      const v = Math.round(((lineOnScreen - rect.top) / rect.height) * H / 4) * 4; // 4-unit steps = far fewer re-renders
      setLitY(prev => (prev === v ? prev : v));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); }; // at most once per frame
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    update();
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      cancelAnimationFrame(raf);
    };
  }, [H, road.lightUpLinePercentOfScreen]);

  // Reaching the projects section with the whole red trail lit = advancement.
  useEffect(() => {
    if (litY > sections.projectsSectionStartsAtY + 200) unlockAdvancement(ADV_TRAIL);
  }, [litY, sections.projectsSectionStartsAtY]);

  // ── ROAD-EXTEND ANIMATION ──
  // grow = 0..1, how much of the selected project road has been "built" since the last switch.
  const [grow, setGrow] = useState(1);
  const prevSel = useRef(sel);
  useEffect(() => {
    if (prevSel.current === sel) return; // first mount (and React StrictMode's re-run): no animation
    prevSel.current = sel;
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / ROAD_GROW_MS);
      setGrow(1 - Math.pow(1 - t, 3)); // ease-out
      if (t < 1) raf = requestAnimationFrame(step);
    };
    setGrow(0);
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [sel]);

  // Where the stage starts inside the full-width side background (so textures line up without a giant layer).
  const [stageLeft, setStageLeft] = useState(0);
  useEffect(() => {
    const measure = () => setStageLeft(wrapRef.current?.offsetLeft || 0);
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  // The red→green blend band around the section boundary (see the <defs> masks below).
  const blend = {
    top: sections.projectsSectionStartsAtY - BLEND_HALF_HEIGHT,
    mid: sections.projectsSectionStartsAtY,
    bottom: sections.projectsSectionStartsAtY + BLEND_HALF_HEIGHT,
  };

  const frac = (k: string) => litFraction(profiles[k], litY);

  const px = (x: number) => `${(x / W) * 100}%`;
  const py = (y: number) => `${(y / H) * 100}%`;

  // Which project road is showing (one per button).
  const roadKey = ROADS[sel].key;
  const projCards = projByRoad[roadKey];

  // Hotbar: the last hovered experience, otherwise the furthest one (in trail order) that is lit.
  // When scrolling lights up a different experience, the hover is forgotten so the scroll takes over again.
  const scrollSel = expCards.reduce((m, c) => (litY >= c.y ? Math.max(m, c.level) : m), 0);
  const prevScrollSel = useRef(scrollSel);
  useEffect(() => {
    if (prevScrollSel.current !== scrollSel) { prevScrollSel.current = scrollSel; onHover(null); }
  }, [scrollSel, onHover]);
  const hotbarSel = hover ?? scrollSel;

  return (
    <div className="relative w-full overflow-hidden bg-[#111111]">

      {/* ═════ FULL-WIDTH SIDE BACKGROUND ═════
          Same textures as the two sections, but stretched edge to edge so there are no white strips.
          The texture layers are offset by the stage's left edge so the pattern lines up with the sections. */}
      <div data-section="experience" className="absolute inset-x-0 top-0 bg-[#4a3424] overflow-hidden" style={{ height: py(sections.projectsSectionStartsAtY) }}>
        <div className="absolute inset-0 opacity-40 mix-blend-multiply" style={{ backgroundImage: `url('https://www.transparenttextures.com/patterns/dark-matter.png')`, backgroundSize: '256px 256px', backgroundPosition: `${stageLeft}px 0` }} />
        <div className="absolute inset-0 opacity-15" style={{ backgroundImage: `linear-gradient(45deg, #000 25%, transparent 25%), linear-gradient(-45deg, #000 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #000 75%), linear-gradient(-45deg, transparent 75%, #000 75%)`, backgroundSize: '64px 64px', backgroundPosition: Array(4).fill(`${stageLeft}px 0`).join(',') }} />
        <div className="absolute inset-x-0 bottom-0" style={JUNCTION_FADE} />
      </div>
      <div data-section="projects" className="absolute inset-x-0 bottom-0 bg-[#111111] overflow-hidden" style={{ top: py(sections.projectsSectionStartsAtY) }}>
        <div className="absolute inset-0" style={{ backgroundImage: 'radial-gradient(circle at 0 0, rgba(52,211,153,0.08) 1.2px, transparent 1.7px)', backgroundSize: '40px 40px', backgroundPosition: `${stageLeft}px 0`, ...JUNCTION_FADE_IN }} />
      </div>

      {/* ═════ THE 1400-WIDE STAGE ═════ */}
      <div ref={wrapRef} className="relative w-full max-w-[1400px] mx-auto" style={{ aspectRatio: `${W} / ${H}` }}>

        {/* ═════════════════════════════════════════════════════════════════════════
          BACKGROUNDS
          ═════════════════════════════════════════════════════════════════════════ */}
        <section
          id="experience"
          className="absolute top-0 w-full bg-[#4a3424] overflow-hidden z-0"
          style={{ height: py(sections.projectsSectionStartsAtY) }}
        >
          <div className="absolute inset-0 opacity-40 pointer-events-none mix-blend-multiply" style={{ backgroundImage: `url('https://www.transparenttextures.com/patterns/dark-matter.png')`, backgroundSize: '256px 256px' }} />
          <div className="absolute inset-0 opacity-15 pointer-events-none" style={{ backgroundImage: `linear-gradient(45deg, #000 25%, transparent 25%), linear-gradient(-45deg, #000 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #000 75%), linear-gradient(-45deg, transparent 75%, #000 75%)`, backgroundSize: '64px 64px' }} />
          <RedstoneDustBackground />
          <div className="absolute inset-x-0 bottom-0 pointer-events-none z-10" style={JUNCTION_FADE} />
        </section>

        <section
          id="projects"
          className="absolute w-full bg-[#111111] overflow-hidden z-0"
          style={{ top: py(sections.projectsSectionStartsAtY), height: py(H - sections.projectsSectionStartsAtY) }}
        >
          {/* grid + circuit traces fade in below the boundary instead of starting on a hard line */}
          <div className="absolute inset-0" style={JUNCTION_FADE_IN}>
            <CircuitBackground gridVisible={true} />
          </div>
        </section>

        {/* ═════════════════════════════════════════════════════════════════════════
          SVG TRAIL LAYER
          ═════════════════════════════════════════════════════════════════════════ */}
        <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 w-full h-full pointer-events-none z-10" aria-hidden>
          <defs>
            {/* Three horizontal strips: pure red above the band, the blend band, pure green below.
                The (costly) masks are only ever painted inside the band strip. */}
            <clipPath id="clip-red-solid"><rect x="0" y="0" width={W} height={blend.top} /></clipPath>
            {/* 1 unit of overlap each side so anti-aliasing can't leave a hairline seam between strips */}
            <clipPath id="clip-band"><rect x="0" y={blend.top - 1} width={W} height={blend.bottom - blend.top + 2} /></clipPath>
            <clipPath id="clip-green-solid"><rect x="0" y={blend.bottom} width={W} height={H - blend.bottom} /></clipPath>

            {/* fade 1→0 over: the whole band (dim road), the top half (red→amber), the bottom half (amber→green) */}
            {([['fade-all', blend.top, blend.bottom], ['fade-top', blend.top, blend.mid], ['fade-bot', blend.mid, blend.bottom]] as const).map(([id, y1, y2]) => (
              <React.Fragment key={id}>
                <linearGradient id={`g-${id}`} gradientUnits="userSpaceOnUse" x1="0" y1={y1} x2="0" y2={y2}>
                  {FADE_STOPS.map(([o, a]) => <stop key={o} offset={o} stopColor="#fff" stopOpacity={a} />)}
                </linearGradient>
                <mask id={`m-${id}`} maskUnits="userSpaceOnUse" x="0" y={blend.top - 1} width={W} height={blend.bottom - blend.top + 2}>
                  {/* above the fade = fully visible, below it = hidden */}
                  <rect x="0" y={blend.top - 1} width={W} height={y1 - blend.top + 1} fill="#fff" />
                  <rect x="0" y={y1} width={W} height={y2 - y1} fill={`url(#g-${id})`} />
                </mask>
              </React.Fragment>
            ))}

            {/* outline + glow colours change smoothly through the band too */}
            <linearGradient id="g-outline" gradientUnits="userSpaceOnUse" x1="0" y1={blend.top} x2="0" y2={blend.bottom}>
              <stop offset="0" stopColor="#2a0505" />
              <stop offset="0.5" stopColor="#2a1605" />
              <stop offset="1" stopColor="#01120c" />
            </linearGradient>
            <linearGradient id="g-glow" gradientUnits="userSpaceOnUse" x1="0" y1={blend.top} x2="0" y2={blend.bottom}>
              <stop offset="0" stopColor="#ff2a1a" />
              <stop offset="0.5" stopColor="#ffaa00" />
              <stop offset="1" stopColor="#10b981" />
            </linearGradient>
            <pattern id="mc-amber-active" x="0" y="0" width="32" height="32" patternUnits="userSpaceOnUse">
              <rect width="32" height="32" fill="#ffaa00" />
              <rect x="8" y="0" width="8" height="8" fill="#ffc233" />
              <rect x="24" y="0" width="8" height="8" fill="#e69500" />
              <rect x="0" y="8" width="8" height="8" fill="#ffd25c" />
              <rect x="16" y="8" width="8" height="8" fill="#ffe08a" />
              <rect x="8" y="16" width="8" height="8" fill="#ffb31a" />
              <rect x="24" y="16" width="8" height="8" fill="#ffc233" />
              <rect x="0" y="24" width="8" height="8" fill="#e69500" />
              <rect x="16" y="24" width="8" height="8" fill="#f59e0b" />
            </pattern>

            <filter id="exp-redstone-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="8" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <pattern id="mc-redstone-inactive" x="0" y="0" width="32" height="32" patternUnits="userSpaceOnUse">
              <rect width="32" height="32" fill="#2a0505" />
              <rect x="8" y="0" width="8" height="8" fill="#4d0909" />
              <rect x="24" y="0" width="8" height="8" fill="#360505" />
              <rect x="0" y="8" width="8" height="8" fill="#5c0b0b" />
              <rect x="16" y="8" width="8" height="8" fill="#7a0d0d" />
              <rect x="8" y="16" width="8" height="8" fill="#360505" />
              <rect x="24" y="16" width="8" height="8" fill="#690b0b" />
              <rect x="0" y="24" width="8" height="8" fill="#4d0909" />
              <rect x="16" y="24" width="8" height="8" fill="#2a0505" />
            </pattern>
            <pattern id="mc-redstone-active" x="0" y="0" width="32" height="32" patternUnits="userSpaceOnUse">
              <rect width="32" height="32" fill="#ff0000" />
              <rect x="8" y="0" width="8" height="8" fill="#ff3300" />
              <rect x="24" y="0" width="8" height="8" fill="#cc0000" />
              <rect x="0" y="8" width="8" height="8" fill="#ff5500" />
              <rect x="16" y="8" width="8" height="8" fill="#ff8800" />
              <rect x="8" y="16" width="8" height="8" fill="#ff1100" />
              <rect x="24" y="16" width="8" height="8" fill="#ff6600" />
              <rect x="0" y="24" width="8" height="8" fill="#ee0000" />
              <rect x="16" y="24" width="8" height="8" fill="#dd0000" />
            </pattern>

            <filter id="proj-circuit-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="8" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <pattern id="mc-pcb-inactive" x="0" y="0" width="32" height="32" patternUnits="userSpaceOnUse">
              <rect width="32" height="32" fill="#01120c" />
              <rect x="8" y="0" width="8" height="8" fill="#021f15" />
              <rect x="24" y="0" width="8" height="8" fill="#01170f" />
              <rect x="0" y="8" width="8" height="8" fill="#032b1d" />
              <rect x="16" y="8" width="8" height="8" fill="#043c29" />
              <rect x="8" y="16" width="8" height="8" fill="#01170f" />
              <rect x="24" y="16" width="8" height="8" fill="#032b1d" />
              <rect x="0" y="24" width="8" height="8" fill="#021f15" />
              <rect x="16" y="24" width="8" height="8" fill="#01120c" />
            </pattern>
            <pattern id="mc-pcb-active" x="0" y="0" width="32" height="32" patternUnits="userSpaceOnUse">
              <rect width="32" height="32" fill="#10b981" />
              <rect x="8" y="0" width="8" height="8" fill="#34d399" />
              <rect x="24" y="0" width="8" height="8" fill="#059669" />
              <rect x="0" y="8" width="8" height="8" fill="#6ee7b7" />
              <rect x="16" y="8" width="8" height="8" fill="#a7f3d0" />
              <rect x="8" y="16" width="8" height="8" fill="#10b981" />
              <rect x="24" y="16" width="8" height="8" fill="#34d399" />
              <rect x="0" y="24" width="8" height="8" fill="#059669" />
              <rect x="16" y="24" width="8" height="8" fill="#059669" />
            </pattern>
          </defs>

          {/* ── ROADS ──
            Layer order matters: (1) smooth outlines, (2) dim fills, (3) lit fills + glow.
            Only the INNER fill (2 and 3) is pixelated by the red/green clips; outlines are never pixelated,
            so nothing pokes out past the edge of the road.
            roads.exp.svgPath seamlessly spans from Y=260 all the way down to Y=2655 (fork junction),
            avoiding any rounded cap or stroke seam at the section boundary.
            Project roads are drawn only up to `grow` (the road-extend animation after switching roads). */}
          {(() => {
            const built = grow < 1 ? dash(grow) : {};
            const expD = roads.exp.svgPath;
            const projD = (roads as any)[roadKey].svgPath as string;
            const expLit = dash(frac('exp'));
            const projLit = dash(Math.min(frac(roadKey), grow));
            const w = road.innerWidth;
            return (
              <g fill="none" strokeLinecap="round" strokeLinejoin="round">
                {/* 0. CHEAP GLOW (two wide see-through strokes under everything). The red road's glow uses
                    the red→amber→green gradient, so it changes colour together with the road. */}
                {!USE_BLUR_GLOW && (
                  <>
                    <g stroke="url(#g-glow)">
                      <path d={expD} strokeWidth={w + 26} opacity={0.10} {...expLit} />
                      <path d={expD} strokeWidth={w + 13} opacity={0.22} {...expLit} />
                    </g>
                    <g stroke="#10b981">
                      <path d={projD} strokeWidth={w + 26} opacity={0.10} {...projLit} />
                      <path d={projD} strokeWidth={w + 13} opacity={0.22} {...projLit} />
                    </g>
                  </>
                )}

                {/* 1. OUTLINES (one colour gradient, no seams) */}
                <path d={expD} stroke="url(#g-outline)" strokeWidth={road.outerWidth} />
                <path d={projD} stroke="#01120c" strokeWidth={road.outerWidth} {...built} />

                {/* 2. DIM FILLS: red above the band, green below, a soft crossfade inside it */}
                <path d={expD} stroke="url(#mc-redstone-inactive)" strokeWidth={w} clipPath="url(#clip-red-solid)" />
                <g clipPath="url(#clip-band)">
                  <path d={expD} stroke="url(#mc-pcb-inactive)" strokeWidth={w} />
                  <path d={expD} stroke="url(#mc-redstone-inactive)" strokeWidth={w} mask="url(#m-fade-all)" />
                </g>
                <path d={expD} stroke="url(#mc-pcb-inactive)" strokeWidth={w} clipPath="url(#clip-green-solid)" />
                <path d={projD} stroke="url(#mc-pcb-inactive)" strokeWidth={w} {...built} />

                {/* 3. LIT FILLS: red → (orange) → amber → (yellow-green) → green through the band */}
                <g filter={USE_BLUR_GLOW ? 'url(#exp-redstone-glow)' : undefined}>
                  <path d={expD} stroke="url(#mc-redstone-active)" strokeWidth={w} clipPath="url(#clip-red-solid)" {...expLit} />
                  <g clipPath="url(#clip-band)">
                    <path d={expD} stroke="url(#mc-pcb-active)" strokeWidth={w} {...expLit} />
                    <path d={expD} stroke="url(#mc-amber-active)" strokeWidth={w} mask="url(#m-fade-bot)" {...expLit} />
                    <path d={expD} stroke="url(#mc-redstone-active)" strokeWidth={w} mask="url(#m-fade-top)" {...expLit} />
                  </g>
                  <path d={expD} stroke="url(#mc-pcb-active)" strokeWidth={w} clipPath="url(#clip-green-solid)" {...expLit} />
                </g>
                <g filter={USE_BLUR_GLOW ? 'url(#proj-circuit-glow)' : undefined}>
                  <path d={projD} stroke="url(#mc-pcb-active)" strokeWidth={w} {...projLit} />
                </g>
              </g>
            );
          })()}

          {/* ── CHECKPOINT NODES (EXP) ── */}
          {expCards.map(s => {
            const isLit = litY >= s.y;
            return (
              <g key={`exp-node-${s.index}`}>
                <rect x={s.x - 20} y={s.y - 20} width={40} height={40} fill={isLit ? '#ef4444' : '#4a1212'} stroke={isLit ? '#fca5a5' : '#2b0909'} strokeWidth={4} transform={`rotate(45 ${s.x} ${s.y})`} />
                <circle cx={s.x} cy={s.y} r={8} fill={isLit ? '#fee2e2' : '#6b1c1c'} />
              </g>
            );
          })}

          {/* ── CHECKPOINT NODES (PROJ) ── */}
          {projCards.filter(s => grow >= s.t).map(s => {
            const isLit = litY >= s.y;
            return (
              <g key={`proj-node-${s.id}-${roadKey}`}>
                <circle cx={s.x} cy={s.y} r={18} fill={isLit ? '#042f2e' : '#021812'} stroke={isLit ? '#10b981' : '#064e3b'} strokeWidth={4} />
                <circle cx={s.x} cy={s.y} r={8} fill={isLit ? '#6ee7b7' : '#044332'} />
              </g>
            );
          })}
        </svg>

        {/* ═════════════════════════════════════════════════════════════════════════
          HTML CONTENT LAYER (Headings, Cards)
          ═════════════════════════════════════════════════════════════════════════ */}

        {/* ── EXPERIENCES HEADING ── */}
        <div className="absolute w-full px-6 md:px-12 pt-16 z-20 pointer-events-none" style={{ top: 0 }}>
          <ExperiencesHeading hotbar={<Hotbar cards={expCards} selected={hotbarSel} onHover={onHover} />} />
        </div>

        {/* ── PROJECTS HEADING & FORK ── */}
        <div className="absolute w-full px-6 md:px-12 pt-16 z-20 pointer-events-none" style={{ top: py(sections.projectsSectionStartsAtY) }}>
          <ProjectsHeading />
          <div className="max-w-4xl mx-auto mt-8 mb-16 pointer-events-auto">
            <RoadPicker sel={sel} onSelect={onSelect} counts={counts} />
          </div>
        </div>

        {/* ── CARDS (memoised: they only re-render when their own lit state changes) ── */}
        {expCards.map(s => (
          <ExpCard key={`exp-card-${s.index}`} s={s} isLit={litY >= s.y} left={px(s.x)} top={py(s.y)} width={`${(cardSize.experience.w / W) * 100}%`} onOpen={onOpen} onHover={onHover} />
        ))}
        {projCards.map(s => (
          <ProjCard key={`proj-card-${s.id}-${roadKey}`} s={s} isLit={litY >= s.y} shown={grow >= s.t} left={px(s.x)} top={py(s.y)} width={`${(cardSize.project.w / W) * 100}%`} onOpen={onOpen} />
        ))}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// MOBILE / TABLET: a straight vertical trail down the left edge, same cards,
// same light-up-as-you-scroll behaviour, same road picker.
// ─────────────────────────────────────────────────────────────────────────────
const LIGHT_LINE = 0.6; // same 60%-down-the-screen line as desktop

function MobileTrail({ expCards, projByRoad, sel, onSelect, counts, onOpen, hover, onHover }: LayoutProps) {
  const expListRef = useRef<HTMLDivElement>(null);
  const projListRef = useRef<HTMLDivElement>(null);
  const [lit, setLit] = useState({ expFill: 0, expLit: 0, projFill: 0, projLit: 0 });

  // Projects in the order you meet them walking down the chosen road.
  const projOrdered = useMemo(() => [...projByRoad[ROADS[sel].key]].sort((a, b) => a.t - b.t), [projByRoad, sel]);

  useEffect(() => {
    let raf = 0;
    const measure = (list: HTMLDivElement | null, line: number) => {
      if (!list) return { fill: 0, n: 0 };
      const r = list.getBoundingClientRect();
      const fill = Math.min(1, Math.max(0, (line - r.top) / r.height));
      let n = 0;
      list.querySelectorAll<HTMLElement>('[data-node]').forEach(el => {
        const b = el.getBoundingClientRect();
        if (b.top + b.height / 2 <= line) n++;
      });
      return { fill: Math.round(fill * 400) / 400, n };
    };
    const update = () => {
      raf = 0;
      const line = window.innerHeight * LIGHT_LINE;
      const e = measure(expListRef.current, line);
      const p = measure(projListRef.current, line);
      setLit(s => (s.expFill === e.fill && s.expLit === e.n && s.projFill === p.fill && s.projLit === p.n)
        ? s : { expFill: e.fill, expLit: e.n, projFill: p.fill, projLit: p.n });
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(update); };
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    update();
    return () => {
      window.removeEventListener('scroll', on);
      window.removeEventListener('resize', on);
      cancelAnimationFrame(raf);
    };
  }, [projOrdered]);

  useEffect(() => {
    if (lit.expLit >= expCards.length && lit.expFill >= 1) unlockAdvancement(ADV_TRAIL);
  }, [lit.expLit, lit.expFill, expCards.length]);

  // Same "last action wins" hotbar rule as desktop (see DesktopTrail).
  const scrollSel = Math.max(0, lit.expLit - 1);
  const prevScrollSel = useRef(scrollSel);
  useEffect(() => {
    if (prevScrollSel.current !== scrollSel) { prevScrollSel.current = scrollSel; onHover(null); }
  }, [scrollSel, onHover]);

  return (
    <div className="relative w-full overflow-hidden">
      {/* ═════ EXPERIENCES ═════ */}
      <section id="experience" className="relative bg-[#4a3424] pb-40 overflow-hidden">
        <div className="absolute inset-0 opacity-40 pointer-events-none mix-blend-multiply" style={{ backgroundImage: `url('https://www.transparenttextures.com/patterns/dark-matter.png')`, backgroundSize: '256px 256px' }} />
        <div className="absolute inset-0 opacity-15 pointer-events-none" style={{ backgroundImage: `linear-gradient(45deg, #000 25%, transparent 25%), linear-gradient(-45deg, #000 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #000 75%), linear-gradient(-45deg, transparent 75%, #000 75%)`, backgroundSize: '64px 64px' }} />

        <div className="relative z-20 px-5 sm:px-8 pt-16">
          <ExperiencesHeading hotbar={<Hotbar cards={expCards} selected={hover ?? scrollSel} onHover={onHover} />} />
        </div>

        <div ref={expListRef} className="relative z-20 mt-14 mx-4 sm:mx-10 max-w-2xl md:mx-auto">
          {/* the redstone rail */}
          <div className="absolute left-[18px] top-0 bottom-0 w-[14px] bg-[#2a0505] border-x-2 border-[#140202]" />
          <div
            className="absolute left-[18px] top-0 w-[14px] bg-gradient-to-b from-[#ff5500] via-[#ff1100] to-[#ff0000] border-x-2 border-[#7a0d0d] shadow-[0_0_16px_rgba(255,42,26,0.7)] transition-[height] duration-150"
            style={{ height: `${lit.expFill * 100}%` }}
          />
          <div className="space-y-10">
            {expCards.map((c, i) => {
              const on = i < lit.expLit;
              return (
                <div key={c.level} id={`exp-card-${c.level}`} className="relative pl-14" onMouseEnter={() => onHover(c.level)}>
                  <div
                    data-node
                    className={`absolute left-[25px] top-1/2 w-6 h-6 -translate-x-1/2 -translate-y-1/2 rotate-45 border-[3px] transition-colors ${on
                      ? 'bg-[#ef4444] border-[#fca5a5] shadow-[0_0_14px_rgba(239,68,68,0.85)]'
                      : 'bg-[#4a1212] border-[#2b0909]'}`}
                  />
                  <ExpCardBody it={c.item} level={c.level} isLit={on} onOpen={onOpen} />
                </div>
              );
            })}
          </div>
        </div>
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-[#111111] pointer-events-none z-10" />
      </section>

      {/* ═════ PROJECTS ═════ */}
      <section id="projects" className="relative bg-[#111111] pb-28 overflow-hidden">
        <CircuitBackground gridVisible={true} />
        <div className="relative z-20 px-5 sm:px-8 pt-16">
          <ProjectsHeading />
          <div className="mt-8 max-w-2xl mx-auto">
            <RoadPicker sel={sel} onSelect={onSelect} counts={counts} />
          </div>
        </div>

        <div ref={projListRef} className="relative z-20 mt-14 mx-4 sm:mx-10 max-w-2xl md:mx-auto">
          <div className="absolute left-[18px] top-0 bottom-0 w-[14px] bg-[#01120c] border-x-2 border-[#000805]" />
          <div
            className="absolute left-[18px] top-0 w-[14px] bg-gradient-to-b from-[#6ee7b7] via-[#10b981] to-[#059669] border-x-2 border-[#064e3b] shadow-[0_0_16px_rgba(16,185,129,0.7)] transition-[height] duration-150"
            style={{ height: `${lit.projFill * 100}%` }}
          />
          <AnimatePresence mode="wait">
            <motion.div
              key={sel}
              className="space-y-10"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.25 }}
            >
              {projOrdered.map((c, i) => {
                const on = i < lit.projLit;
                return (
                  <div key={c.id} className="relative pl-14">
                    <div
                      data-node
                      className={`absolute left-[25px] top-1/2 w-7 h-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] flex items-center justify-center transition-colors ${on
                        ? 'bg-[#042f2e] border-[#10b981] shadow-[0_0_14px_rgba(16,185,129,0.8)]'
                        : 'bg-[#021812] border-[#064e3b]'}`}
                    >
                      <span className={`w-2.5 h-2.5 rounded-full ${on ? 'bg-[#6ee7b7]' : 'bg-[#044332]'}`} />
                    </div>
                    <ProjCardBody it={c.item} isLit={on} onOpen={onOpen} />
                  </div>
                );
              })}
            </motion.div>
          </AnimatePresence>
        </div>
      </section>
    </div>
  );
}
