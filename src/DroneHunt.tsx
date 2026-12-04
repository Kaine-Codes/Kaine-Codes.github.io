import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { unlockAdvancement } from './Advancements';

// ─────────────────────────────────────────────────────────────────────────────
// EASTER EGG: DRONE HUNT
// Clicking the HARDWARE card in "Technical Arsenal" calls startDroneHunt(). A drone flies in,
// hunts the cursor and fires at it. Survive DURATION seconds, or click the drone DRONE_HP
// times to shoot it down. There's no way out — you have to play it. Mount <DroneHunt /> once (App does).
// All per-frame work happens in refs + one canvas, so React only re-renders on score changes.
// ─────────────────────────────────────────────────────────────────────────────

const START_EVENT = 'portfolio:drone-hunt';

export function startDroneHunt(x?: number, y?: number) {
  window.dispatchEvent(new CustomEvent(START_EVENT, { detail: { x, y } }));
}

// ── Tuning ── (tweak these to make it easier/harder)
const DURATION = 10;      // seconds you have to survive
const INTRO = 1.2;        // seconds the drone spends flying in before it starts shooting
const OUTRO = 2.4;        // seconds the result banner stays up
const DRONE_HP = 3;       // clicks needed to shoot it down
const MAX_SPEED = 430;    // px/s
const ACCEL = 1100;       // px/s² — how hard it can turn
const HOVER_DIST = 170;   // distance it likes to keep from the cursor
const FIRE_EVERY = 0.8;   // seconds between shots (gets a bit faster over time)
const AIM_TIME = 0.32;    // the red laser sight shows this long before each shot
const BULLET_SPEED = 600; // px/s
const HIT_RADIUS = 11;    // how close a bullet must get to the cursor to count
const DRONE_SIZE = 80;

type Phase = 'idle' | 'intro' | 'fight' | 'survived' | 'killed';
type Bullet = { x: number; y: number; vx: number; vy: number };
type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number };

export default function DroneHunt() {
  const [active, setActive] = useState(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [hits, setHits] = useState(0);
  const [hp, setHp] = useState(DRONE_HP);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const droneRef = useRef<HTMLDivElement>(null);
  const turretRef = useRef<SVGGElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const startPos = useRef({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
  const onDroneClick = useRef<(e: ReactPointerEvent) => void>(() => {});
  const running = useRef(false);

  // Listen for the trigger
  useEffect(() => {
    const start = (e: Event) => {
      if (running.current) return;
      if (!window.matchMedia('(pointer: fine)').matches) return; // needs a mouse
      const d = (e as CustomEvent<{ x?: number; y?: number }>).detail;
      if (d?.x != null && d?.y != null) startPos.current = { x: d.x, y: d.y };
      running.current = true;
      setActive(true);
    };
    window.addEventListener(START_EVENT, start);
    return () => window.removeEventListener(START_EVENT, start);
  }, []);

  // The game itself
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

    const mouse = { ...startPos.current, vx: 0, vy: 0, t: performance.now() };
    const onMove = (e: PointerEvent) => {
      const now = performance.now();
      const dt = Math.max(1, now - mouse.t) / 1000;
      mouse.vx = mouse.vx * 0.7 + ((e.clientX - mouse.x) / dt) * 0.3;
      mouse.vy = mouse.vy * 0.7 + ((e.clientY - mouse.y) / dt) * 0.3;
      mouse.x = e.clientX; mouse.y = e.clientY; mouse.t = now;
    };

    // Drone enters from whichever side is further from the cursor
    const fromRight = mouse.x < W / 2;
    const g = {
      phase: 'intro' as Phase, phaseT: 0, totalT: 0,
      x: fromRight ? W + DRONE_SIZE : -DRONE_SIZE, y: Math.max(120, mouse.y - 160),
      vx: fromRight ? -500 : 500, vy: 0,
      orbit: Math.random() * Math.PI * 2,
      hp: DRONE_HP, hits: 0, flash: 0, invuln: 0,
      fireT: FIRE_EVERY, aim: 0,
      bullets: [] as Bullet[], sparks: [] as Spark[],
    };

    const setPhaseBoth = (p: Phase) => { g.phase = p; g.phaseT = 0; setPhase(p); };
    setPhaseBoth('intro');
    setHits(0); setHp(DRONE_HP);

    const burst = (x: number, y: number, n: number, colors: string[], speed: number) => {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = speed * (0.3 + Math.random() * 0.7);
        const life = 0.4 + Math.random() * 0.5;
        g.sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, max: life, color: colors[(Math.random() * colors.length) | 0], size: Math.random() > 0.5 ? 4 : 3 });
      }
    };

    const flashScreen = () => {
      flashRef.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, easing: 'ease-out' });
    };

    onDroneClick.current = (e) => {
      e.preventDefault(); e.stopPropagation();
      if (g.phase !== 'fight' && g.phase !== 'intro') return;
      g.hp -= 1; g.flash = 0.12;
      setHp(g.hp);
      burst(g.x, g.y, 14, ['#ffffff', '#34d399', '#fde047'], 260);
      // knock it back away from the click
      const dx = g.x - e.clientX, dy = g.y - e.clientY, d = Math.hypot(dx, dy) || 1;
      g.vx += (dx / d) * 500; g.vy += (dy / d) * 500;
      if (g.hp <= 0) {
        burst(g.x, g.y, 60, ['#ef4444', '#f97316', '#fde047', '#ffffff', '#34d399'], 520);
        g.bullets.length = 0;
        setPhaseBoth('killed');
      }
    };

    const end = () => {
      if (!running.current) return;
      running.current = false;
      if (g.phase === 'killed') {
        unlockAdvancement({ id: 'drone-down', title: 'Anti-Air', desc: 'Shot down the rogue drone', icon: '/pictures/UI_Elements/redstone.png' });
      } else if (g.hits === 0) {
        unlockAdvancement({ id: 'drone-untouchable', title: 'Untouchable', desc: 'Dodged every single drone shot', icon: '/pictures/UI_Elements/Repeater.png' });
      } else {
        unlockAdvancement({ id: 'drone-survived', title: 'Evasive Maneuvers', desc: 'Survived the drone hunt', icon: '/pictures/UI_Elements/torch.png' });
      }
      setActive(false);
      setPhase('idle');
    };

    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      g.phaseT += dt; g.totalT += dt;
      g.flash = Math.max(0, g.flash - dt);
      g.invuln = Math.max(0, g.invuln - dt);

      // ── phase changes
      if (g.phase === 'intro' && g.phaseT >= INTRO) setPhaseBoth('fight');
      else if (g.phase === 'fight' && g.phaseT >= DURATION) { g.bullets.length = 0; setPhaseBoth('survived'); }
      else if ((g.phase === 'survived' || g.phase === 'killed') && g.phaseT >= OUTRO) { end(); return; }

      // ── movement
      if (g.phase === 'intro' || g.phase === 'fight') {
        g.orbit += dt * 0.9;
        // hover point: a spot HOVER_DIST from the cursor that slowly circles it
        const tx = mouse.x + Math.cos(g.orbit) * HOVER_DIST;
        const ty = mouse.y + Math.sin(g.orbit) * HOVER_DIST * 0.6 - 40;
        const maxV = MAX_SPEED * (1 + g.totalT * 0.04);
        let dvx = (tx - g.x) * 3.2, dvy = (ty - g.y) * 3.2;
        const dl = Math.hypot(dvx, dvy);
        if (dl > maxV) { dvx *= maxV / dl; dvy *= maxV / dl; }
        let ax = dvx - g.vx, ay = dvy - g.vy;
        const al = Math.hypot(ax, ay), maxA = ACCEL * dt;
        if (al > maxA) { ax *= maxA / al; ay *= maxA / al; }
        g.vx += ax; g.vy += ay;
      } else if (g.phase === 'survived') {
        g.vy -= 900 * dt; // retreat upwards
      }
      g.x += g.vx * dt; g.y += g.vy * dt;

      // ── shooting
      const aimAng = Math.atan2(mouse.y - g.y, mouse.x - g.x);
      if (g.phase === 'fight') {
        g.fireT -= dt;
        g.aim = g.fireT <= AIM_TIME ? 1 - g.fireT / AIM_TIME : 0;
        if (g.fireT <= 0) {
          // aim slightly ahead of where the cursor is going
          const lead = 0.12;
          const px = mouse.x + mouse.vx * lead, py = mouse.y + mouse.vy * lead;
          const a = Math.atan2(py - g.y, px - g.x);
          g.bullets.push({ x: g.x + Math.cos(a) * 30, y: g.y + Math.sin(a) * 30, vx: Math.cos(a) * BULLET_SPEED, vy: Math.sin(a) * BULLET_SPEED });
          burst(g.x + Math.cos(a) * 30, g.y + Math.sin(a) * 30, 4, ['#fca5a5', '#fde047'], 120);
          g.fireT = FIRE_EVERY * (0.75 + Math.random() * 0.5) * Math.max(0.6, 1 - g.phaseT * 0.03);
          g.aim = 0;
        }
      } else g.aim = 0;

      // ── bullets
      for (let i = g.bullets.length - 1; i >= 0; i--) {
        const b = g.bullets[i];
        b.x += b.vx * dt; b.y += b.vy * dt;
        if (g.invuln <= 0 && Math.hypot(b.x - mouse.x, b.y - mouse.y) < HIT_RADIUS) {
          g.hits += 1; g.invuln = 0.45;
          setHits(g.hits);
          burst(mouse.x, mouse.y, 16, ['#ef4444', '#f87171', '#ffffff'], 300);
          flashScreen();
          g.bullets.splice(i, 1);
          continue;
        }
        if (b.x < -50 || b.y < -50 || b.x > W + 50 || b.y > H + 50) g.bullets.splice(i, 1);
      }

      // ── sparks
      for (let i = g.sparks.length - 1; i >= 0; i--) {
        const s = g.sparks[i];
        s.life -= dt;
        if (s.life <= 0) { g.sparks.splice(i, 1); continue; }
        s.x += s.vx * dt; s.y += s.vy * dt;
        s.vx *= 0.94; s.vy = s.vy * 0.94 + 300 * dt;
      }

      // ── draw canvas (laser, bullets, sparks)
      ctx.clearRect(0, 0, W, H);
      if (g.aim > 0) {
        ctx.save();
        ctx.strokeStyle = `rgba(239,68,68,${0.15 + g.aim * 0.6})`;
        ctx.lineWidth = 1 + g.aim * 1.5;
        ctx.setLineDash([6, 6]);
        ctx.beginPath(); ctx.moveTo(g.x, g.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke();
        ctx.setLineDash([]);
        // lock-on reticle around the cursor
        ctx.beginPath(); ctx.arc(mouse.x, mouse.y, 26 - g.aim * 12, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
      ctx.lineCap = 'round';
      for (const b of g.bullets) {
        const sp = Math.hypot(b.vx, b.vy);
        const tx = b.x - (b.vx / sp) * 16, ty = b.y - (b.vy / sp) * 16;
        ctx.strokeStyle = 'rgba(239,68,68,0.35)'; ctx.lineWidth = 8;
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(b.x, b.y); ctx.stroke();
        ctx.strokeStyle = '#fecaca'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      for (const s of g.sparks) {
        ctx.globalAlpha = s.life / s.max;
        ctx.fillStyle = s.color;
        ctx.fillRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size);
      }
      ctx.globalAlpha = 1;

      // ── position the drone element
      const el = droneRef.current;
      if (el) {
        const tilt = Math.max(-22, Math.min(22, g.vx * 0.05));
        el.style.transform = `translate3d(${g.x - DRONE_SIZE / 2}px, ${g.y - DRONE_SIZE / 2}px, 0) rotate(${tilt}deg)`;
        el.style.filter = g.flash > 0 ? 'brightness(3) saturate(0)' : '';
        el.style.opacity = g.phase === 'killed' ? '0' : g.phase === 'survived' ? String(Math.max(0, 1 - g.phaseT / 1.2)) : '1';
        turretRef.current?.setAttribute('transform', `rotate(${(aimAng * 180) / Math.PI - tilt + 90} 40 40)`);
      }
      if (barRef.current) {
        const left = g.phase === 'fight' ? 1 - g.phaseT / DURATION : g.phase === 'intro' ? 1 : 0;
        barRef.current.style.transform = `scaleX(${Math.max(0, left)})`;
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

  if (!active) return null;

  const banner =
    phase === 'intro' ? { top: '⚠ HOSTILE DRONE INBOUND', sub: 'Dodge its shots for 10s — or click it to shoot it down', color: 'text-red-400' } :
    phase === 'survived' ? { top: hits === 0 ? 'FLAWLESS — 0 HITS' : 'SURVIVED', sub: hits === 0 ? 'Not a scratch.' : `You took ${hits} hit${hits === 1 ? '' : 's'}.`, color: 'text-emerald-300' } :
    phase === 'killed' ? { top: 'TARGET DESTROYED', sub: hits === 0 ? 'Clean kill. No damage taken.' : `Took ${hits} hit${hits === 1 ? '' : 's'} on the way.`, color: 'text-amber-300' } :
    null;

  return (
    <div className="fixed inset-0 z-[140] pointer-events-none select-none" aria-live="polite">
      {/* red damage flash */}
      <div ref={flashRef} className="absolute inset-0 opacity-0" style={{ boxShadow: 'inset 0 0 120px 30px rgba(239,68,68,0.55)' }} />

      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />

      {/* the drone (clickable) */}
      <div
        ref={droneRef}
        onPointerDown={(e) => onDroneClick.current(e)}
        className="absolute top-0 left-0 pointer-events-auto cursor-pointer will-change-transform"
        style={{ width: DRONE_SIZE, height: DRONE_SIZE, transform: 'translate3d(-200px,-200px,0)' }}
        role="button"
        aria-label="Hostile drone — click to shoot it"
      >
        <DroneSprite turretRef={turretRef} />
      </div>

      {/* HUD */}
      <div className="absolute top-24 left-1/2 -translate-x-1/2 w-[min(92vw,380px)] font-mono">
        <div className="bg-black/85 border border-red-500/60 rounded-lg px-4 py-3 shadow-[0_0_30px_rgba(239,68,68,0.25)]">
          <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.3em]">
            <span className="text-red-400 font-bold flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" /> Drone Hunt
            </span>
            <span className="text-white/40">No escape</span>
          </div>
          <div className="mt-2 h-1.5 bg-white/10 rounded overflow-hidden">
            <div ref={barRef} className="h-full bg-gradient-to-r from-red-500 to-amber-400 origin-left" />
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] uppercase tracking-widest">
            <span className="text-white/70">Hits taken: <span className={hits ? 'text-red-400' : 'text-emerald-400'}>{hits}</span></span>
            <span className="flex items-center gap-1 text-white/70">
              Drone
              {Array.from({ length: DRONE_HP }, (_, i) => (
                <span key={i} className={`w-2.5 h-2.5 border ${i < hp ? 'bg-emerald-400 border-emerald-300' : 'bg-transparent border-white/25'}`} />
              ))}
            </span>
          </div>
        </div>
        {banner && (
          <div className="mt-3 text-center">
            <p className={`text-lg font-black tracking-widest ${banner.color} [text-shadow:0_0_12px_currentColor]`}>{banner.top}</p>
            <p className="text-white/60 text-xs mt-1">{banner.sub}</p>
          </div>
        )}
      </div>
    </div>
  );
}

// Top-down quadcopter. Rotors spin via the .drone-rotor class in index.css.
function DroneSprite({ turretRef }: { turretRef: RefObject<SVGGElement | null> }) {
  const rotors = [[14, 14], [66, 14], [14, 66], [66, 66]];
  return (
    <svg viewBox="0 0 80 80" width={DRONE_SIZE} height={DRONE_SIZE} style={{ filter: 'drop-shadow(0 0 10px rgba(239,68,68,0.45))', overflow: 'visible' }}>
      {/* arms */}
      <g stroke="#1f2937" strokeWidth="5" strokeLinecap="round">
        <line x1="40" y1="40" x2="14" y2="14" />
        <line x1="40" y1="40" x2="66" y2="14" />
        <line x1="40" y1="40" x2="14" y2="66" />
        <line x1="40" y1="40" x2="66" y2="66" />
      </g>
      {/* rotors */}
      {rotors.map(([cx, cy], i) => (
        <g key={i}>
          <circle cx={cx} cy={cy} r="12" fill="rgba(52,211,153,0.10)" stroke="#34d399" strokeOpacity="0.6" strokeWidth="1.5" />
          <g className="drone-rotor" style={{ animationDirection: i % 3 === 0 ? 'normal' : 'reverse' }}>
            <rect x={cx - 11} y={cy - 1.5} width="22" height="3" rx="1.5" fill="#d1fae5" fillOpacity="0.85" />
            <rect x={cx - 1.5} y={cy - 11} width="3" height="22" rx="1.5" fill="#d1fae5" fillOpacity="0.35" />
          </g>
          <circle cx={cx} cy={cy} r="2.5" fill="#0f172a" stroke="#34d399" strokeWidth="1" />
        </g>
      ))}
      {/* body: a little PCB */}
      <rect x="27" y="27" width="26" height="26" rx="4" fill="#0b1210" stroke="#34d399" strokeWidth="2" />
      <rect x="33" y="31" width="14" height="9" rx="1" fill="#111827" stroke="#10b981" strokeWidth="0.8" />
      <g stroke="#10b981" strokeWidth="0.8">
        <line x1="35" y1="31" x2="35" y2="29" /><line x1="38" y1="31" x2="38" y2="29" />
        <line x1="42" y1="31" x2="42" y2="29" /><line x1="45" y1="31" x2="45" y2="29" />
      </g>
      {/* turret: rotates to face the cursor */}
      <g ref={turretRef}>
        <rect x="38" y="16" width="4" height="16" rx="1" fill="#374151" stroke="#ef4444" strokeWidth="0.8" />
        <circle cx="40" cy="45" r="5" fill="#1f2937" stroke="#ef4444" strokeWidth="1" />
        <circle cx="40" cy="45" r="2.5" fill="#ef4444" className="drone-eye" />
      </g>
    </svg>
  );
}
