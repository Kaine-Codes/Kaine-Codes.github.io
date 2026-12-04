import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { motion, AnimatePresence, MotionConfig, useMotionValue, useSpring, useVelocity, useTransform, useScroll } from 'motion/react';
import { Github, Linkedin, Cpu, DraftingCompass, Braces, Layers, CircuitBoard, Mail, Zap, Menu, X, ArrowUp } from 'lucide-react';
import TrailSection from './TrailSection';
import LegoSparkleBackground from './LegoSparkleBackground';
import CircuitBackground from './CircuitBackground';
import AdvancementToasts, { unlockAdvancement, AdvancementCounter } from './Advancements';
import DroneHunt, { startDroneHunt } from './DroneHunt';
import PartsBinOverflow from './PartsBinOverflow';

// --- Types ---
type AppState = 'loading' | 'terminal' | 'portfolio';

// Contact details live here so they're easy to change in one place.
const EMAIL = 'shine.kaine2249@gmail.com';
const GITHUB_URL = 'https://github.com/kaine-codes';
const LINKEDIN_URL = 'https://www.linkedin.com/in/shine-daniel2';
const RESUME_URL = 'https://drive.google.com/drive/folders/1GmLn_n5drEzTfJ9ztFnm-mnKm6DEZlm8?usp=drive_link';

// The intro (loading bar + terminal) plays once per browser tab. Reloads skip straight to the site.
const INTRO_SEEN_KEY = 'intro-seen';

// --- Intro Components ---
const PixelCircle = ({ color, className }: { color: string, className?: string }) => (
  <svg viewBox="0 0 10 10" className={className} fill={color} xmlns="http://www.w3.org/2000/svg">
    <rect x="3" y="0" width="4" height="1" />
    <rect x="3" y="9" width="4" height="1" />
    <rect x="0" y="3" width="1" height="4" />
    <rect x="9" y="3" width="1" height="4" />
    <rect x="2" y="1" width="1" height="1" />
    <rect x="1" y="2" width="1" height="1" />
    <rect x="7" y="1" width="1" height="1" />
    <rect x="8" y="2" width="1" height="1" />
    <rect x="1" y="7" width="1" height="1" />
    <rect x="2" y="8" width="1" height="1" />
    <rect x="8" y="7" width="1" height="1" />
    <rect x="7" y="8" width="1" height="1" />
  </svg>
);

const CustomCursor = () => {
  const cursorX = useMotionValue(-100);
  const cursorY = useMotionValue(-100);

  const cursorRotate = useMotionValue(0);

  // LAG FIX: the inner dot is your real pointer, so it now follows the mouse directly (no spring);
  // before, it was springed too and always trailed a few frames behind, which felt laggy.
  // Only the outer ring keeps some inertia — snappier than before (was stiffness 300 / mass 0.6).
  const springConfig = { damping: 24, stiffness: 520, mass: 0.35 };
  const rotateSpringConfig = { damping: 30, stiffness: 200, mass: 0.8 };
  const cursorXSpring = useSpring(cursorX, springConfig);
  const cursorYSpring = useSpring(cursorY, springConfig);
  const cursorRotateSpring = useSpring(cursorRotate, rotateSpringConfig);

  // Lean into the direction of travel: the faster the ring moves, the more it skews, then it springs back.
  // Raise 14 for a stronger effect, lower it for a subtler one.
  const SKEW_MAX = 14;
  const ringVelX = useVelocity(cursorXSpring);
  const ringVelY = useVelocity(cursorYSpring);
  const ringSkewX = useTransform(ringVelX, [-2500, 0, 2500], [-SKEW_MAX, 0, SKEW_MAX]);
  const ringSkewY = useTransform(ringVelY, [-2500, 0, 2500], [-SKEW_MAX, 0, SKEW_MAX]);

  const [isClicking, setIsClicking] = useState(false);
  const [isHovering, setIsHovering] = useState(false);
  const [hoveredSection, setHoveredSection] = useState('intro');
  // Hidden when the mouse leaves the window (it used to freeze at the edge).
  const [inWindow, setInWindow] = useState(true);
  // Only for real mice/trackpads. On touch screens there is no cursor to replace.
  const [enabled, setEnabled] = useState(() => window.matchMedia('(pointer: fine)').matches);

  useEffect(() => {
    const mq = window.matchMedia('(pointer: fine)');
    const on = () => setEnabled(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  // index.css hides the native cursor only while <html> has this class (and only at md+).
  useEffect(() => {
    document.documentElement.classList.toggle('custom-cursor', enabled);
    return () => document.documentElement.classList.remove('custom-cursor');
  }, [enabled]);

  useEffect(() => {
    // Works out what is under the cursor (hover state + which section). Runs on mouse move
    // AND on scroll, because scrolling moves the page under a cursor that stays still.
    let lastX = -1000, lastY = -1000;
    let accumulatedRotation = 0;
    const detect = (x: number, y: number) => {
      const target = document.elementFromPoint(x, y) as HTMLElement | null;
      // (removed bare `svg` from this list — every decorative SVG used to count as "clickable")
      const isClickable = target?.closest('a, button, input, [role="button"], .cursor-pointer');
      setIsHovering(!!isClickable);

      // Determine precise section by looking at elements under cursor
      // (a <section id="..."> or any element with data-section="...")
      const elementsUnder = document.elementsFromPoint(x, y);
      const sectionEl = elementsUnder.find(el =>
        (el.tagName.toLowerCase() === 'section' && el.id) || (el as HTMLElement).dataset?.section
      ) as HTMLElement | undefined;
      if (sectionEl) {
        setHoveredSection(sectionEl.id || sectionEl.dataset.section!);
      }
    };

    let shown = true;
    const moveMouse = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (lastX !== -1000) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const sign = dx >= 0 ? 1 : -1;
        accumulatedRotation += dist * sign * 0.4;
        cursorRotate.set(accumulatedRotation);
      }
      cursorX.set(e.clientX - 16);
      cursorY.set(e.clientY - 16);
      lastX = e.clientX;
      lastY = e.clientY;
      if (!shown) { shown = true; setInWindow(true); } // don't poke React on every single move
      scheduleDetect();
    };

    // elementsFromPoint is expensive, so run it at most once every 80ms (with a trailing run).
    let timer = 0;
    const scheduleDetect = () => {
      if (lastX < 0 || timer) return;
      timer = window.setTimeout(() => { timer = 0; detect(lastX, lastY); }, 80);
    };
    const refreshUnderCursor = scheduleDetect;

    const mouseDown = () => setIsClicking(true);
    const mouseUp = () => setIsClicking(false);
    const leave = () => { shown = false; setInWindow(false); };

    window.addEventListener('pointermove', moveMouse, { passive: true });
    window.addEventListener('scroll', refreshUnderCursor, { passive: true });
    window.addEventListener('resize', refreshUnderCursor);
    window.addEventListener('mousedown', mouseDown);
    window.addEventListener('mouseup', mouseUp);
    document.documentElement.addEventListener('mouseleave', leave);

    return () => {
      window.removeEventListener('pointermove', moveMouse);
      window.removeEventListener('scroll', refreshUnderCursor);
      window.removeEventListener('resize', refreshUnderCursor);
      clearTimeout(timer);
      window.removeEventListener('mousedown', mouseDown);
      window.removeEventListener('mouseup', mouseUp);
      document.documentElement.removeEventListener('mouseleave', leave);
    };
  }, []);

  if (!enabled) return null;

  let cursorColor = '#34d399'; // default modern green
  let ringBgHover = 'rgba(52, 211, 153, 0.2)';
  let isSquare = false;
  let isPixelated = false;

  if (hoveredSection === 'intro') {
    cursorColor = 'rgba(255, 255, 255, 1)'; // white for lego
    ringBgHover = 'rgba(0, 30, 255, 0.2)';
    isPixelated = true;
  } else if (hoveredSection === 'experience') {
    cursorColor = '#ef4444'; // red for minecraft
    ringBgHover = 'rgba(239, 68, 68, 0.2)';
    isSquare = true;
  }

  return (
    <>
      {/* Outer Ring / Pixel Circle */}
      <motion.div
        // (removed mix-blend-screen: it made the browser re-blend everything under the ring on every frame)
        className={`fixed top-0 left-0 w-8 h-8 pointer-events-none z-[9999] will-change-transform hidden md:flex items-center justify-center ${isPixelated ? '' : `border-2 ${isSquare ? 'rounded-none' : 'rounded-full'}`
          }`}
        style={{
          borderColor: isPixelated ? 'transparent' : cursorColor,
          x: cursorXSpring,
          y: cursorYSpring,
          rotate: cursorRotateSpring,
          skewX: ringSkewX,
          skewY: ringSkewY,
          scale: isClicking ? 0.8 : isHovering ? 1.5 : 1,
          opacity: inWindow ? 1 : 0,
          backgroundColor: isPixelated ? 'transparent' : (isHovering ? ringBgHover : 'transparent')
        }}
      >
        {isPixelated && (
          <div className="w-8 h-8 opacity-80" style={{ transform: isHovering ? 'scale(1.2)' : 'scale(1)', transition: 'transform 0.2s' }}>
            <PixelCircle color={cursorColor} className="w-full h-full" />
            {isHovering && <div className="absolute inset-0 bg-white/20 rounded-full blur-sm -z-10" />}
          </div>
        )}
      </motion.div>

      {/* Inner Dot */}
      <motion.div
        className={`fixed top-0 left-0 w-2 h-2 pointer-events-none z-[9999] will-change-transform hidden md:block ${isSquare ? 'rounded-none' : (isPixelated ? 'rounded-sm' : 'rounded-full')}`}
        style={{
          backgroundColor: cursorColor,
          boxShadow: `0 0 10px ${cursorColor}`,
          x: cursorX,
          y: cursorY,
          translateX: 12,
          translateY: 12,
          opacity: isHovering || !inWindow ? 0 : 1
        }}
      />
    </>
  );
};

// FIX: the old version scheduled its timeouts from inside a setState updater (React may run those
// twice) and re-ran whenever the parent re-rendered. Now the bar fills on its own and a separate
// effect fires the finish exactly once.
const LoadingScreen = ({ onComplete }: { onComplete: () => void; key?: string }) => {
  const [percent, setPercent] = useState(0);
  const [isShattering, setIsShattering] = useState(false);
  const done = useRef(onComplete);
  done.current = onComplete;

  useEffect(() => {
    const interval = setInterval(() => setPercent(p => Math.min(100, p + 5)), 15);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (percent < 100) return;
    const a = setTimeout(() => setIsShattering(true), 150);
    const b = setTimeout(() => done.current(), 600);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [percent]);

  return (
    <motion.div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#594433] overflow-hidden"
      exit={{ opacity: 0 }}
    >
      {/* Dirt Texture Loading Background */}
      <div className="absolute inset-0 opacity-50 " style={{
        backgroundImage: 'url("/pictures/UI_Elements/minecraft_loading_screen_bg_dirt.jpg")',
        backgroundSize: '256px 256px'
      }} />

      <motion.div
        className="z-10 flex flex-col items-center"
        animate={isShattering ? {
          y: [0, 20, 800],
          rotate: [0, 5, 20],
          opacity: [1, 1, 0]
        } : { scale: 1, opacity: 1 }}
        transition={{ duration: 0.8, ease: "easeIn" }}
      >
        <h1 className="text-white font-pixel text-2xl tracking-[0.2em] mb-12 drop-shadow-[0_4px_0_rgba(0,0,0,0.5)]">
          {percent === 100 ? 'DONE!' : 'LOADING PORTFOLIO'}
        </h1>

        <div className="relative w-64 h-64 bg-black/40 border-8 border-[#3d2b1f] shadow-2xl flex items-center justify-center overflow-hidden">
          <motion.div
            className="absolute inset-0 border-[12px] border-[#10b981]"
            initial={{ clipPath: 'inset(100% 0 0 0)' }}
            animate={{ clipPath: `inset(${100 - percent}% 0 0 0)` }}
            transition={{ ease: "linear" }}
          />
          <div className="text-white font-pixel text-3xl font-black drop-shadow-[0_4px_0_rgba(0,0,0,0.5)] z-20">
            {percent}%
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};

const TERMINAL_LINES = [
  "> INITIALIZING ECE_PORTFOLIO_V2...",
  "> LOADING CIRCUIT_SCHEMATICS [OK]",
  "> VERIFYING SIGNAL_INTEGRITY [98.2%]",
  "> SYNCHRONIZING HARDWARE_STACK...",
  "> EXECUTING MAIN_BOOT_SEQUENCE...",
  "> FETCHING SHINE_DANIEL.EXE...",
];
const LINE_MS = 250;
const pad2 = (n: number) => String(n).padStart(2, '0');

const TerminalScreen = ({ onComplete }: { onComplete: () => void; key?: string }) => {
  const [lines, setLines] = useState<string[]>([]);
  const [isGlitching, setIsGlitching] = useState(true);
  const done = useRef(onComplete);
  done.current = onComplete;
  // Real timestamps (the visitor's local time) instead of a hard-coded 19:20:xx
  const startedAt = useMemo(() => Date.now(), []);
  const stamp = (i: number) => {
    const d = new Date(startedAt + i * LINE_MS);
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
  };

  useEffect(() => {
    const glitchTimeout = setTimeout(() => setIsGlitching(false), 200);
    let finish = 0;
    let index = 0;
    const interval = setInterval(() => {
      if (index < TERMINAL_LINES.length) {
        const line = TERMINAL_LINES[index];
        setLines((prev) => [...prev, line]);
        index++;
      } else {
        clearInterval(interval);
        finish = window.setTimeout(() => done.current(), 1000);
      }
    }, LINE_MS);

    return () => {
      clearTimeout(glitchTimeout);
      clearInterval(interval);
      clearTimeout(finish);
    };
  }, []);

  return (
    <motion.div
      className={`fixed inset-0 z-50 flex flex-col bg-black p-6 md:p-12 font-mono overflow-hidden ${isGlitching ? 'animate-glitch' : ''}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="max-w-4xl mx-auto w-full">
        <div className="flex items-center justify-between border-b border-emerald-500/20 pb-4 mb-16">
          <div className="flex items-center gap-3">
            <div className="w-3 h-3 rounded-full bg-[#ba1a1a]" />
            <div className="w-3 h-3 rounded-full bg-[#e7c365]" />
            <div className="w-3 h-3 rounded-full bg-[#10b981]" />
          </div>
          <span className="text-emerald-500/30 text-[10px] tracking-widest uppercase font-bold">ECE_CORE // V2.0 </span>
        </div>

        <div className="space-y-4 text-emerald-400">
          {lines.map((line, i) => (
            <motion.div
              key={i}
              initial={{ x: -10, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              className="flex items-start gap-4 md:gap-8"
            >
              <span className="opacity-20 text-[11px] mt-1 tabular-nums">{stamp(i)}</span>
              <p className="text-sm md:text-base tracking-tight leading-none">{line}</p>
            </motion.div>
          ))}
          {lines.length === TERMINAL_LINES.length && (
            <div className="flex items-center gap-4 md:gap-8">
              <span className="opacity-20 text-[11px] tabular-nums invisible">00:00:00</span>
              <motion.span
                animate={{ opacity: [1, 0] }}
                transition={{ repeat: Infinity, duration: 0.8 }}
                className="w-3 h-6 bg-emerald-500"
              />
            </div>
          )}
        </div>
      </div>
      <p className="absolute bottom-6 inset-x-0 text-center text-emerald-500/30 text-[10px] uppercase tracking-[0.4em]">
        press any key to skip
      </p>
    </motion.div>
  );
};

// --- Portfolio Sections ---

const LegoSection = () => {
  const [isCircuitOn, setIsCircuitOn] = useState(false);
  // FIX: start with the real value so phones don't flash the desktop wiring on first paint
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);
  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  // The first time the circuit is closed, it's an advancement.
  const toggleCircuit = () => {
    setIsCircuitOn(on => {
      if (!on) unlockAdvancement({ id: 'circuit', title: 'Closed Loop', desc: 'Flipped the switch and lit up the name', icon: '/pictures/UI_Elements/torch.png' });
      return !on;
    });
  };

  // Sparkle timings picked once (they used to be re-randomised on every render).
  const sparkleDelays = useMemo(() => Array.from({ length: 6 }, () => Math.random() * 2), []);

  // Brick colors computed ONCE on mount — never re-randomised on re-render
  const brickColors = useMemo(() => {
    const ROWS = 20;
    const WHITE = '#ffffff';
    const LIGHT_BLUE = '#b3d9f7';
    const CYAN = '#05f7ef';
    const TEAL = '#2a8a85';
    const BROWN_MID = '#7a5440';
    const BROWN = '#4a3424';
    const rowRecipes: number[][] = [
      [18, 0, 0, 0, 0, 0],
      [18, 0, 0, 0, 0, 0],
      [15, 3, 0, 0, 0, 0],
      [12, 4, 2, 0, 0, 0],
      [9, 5, 4, 0, 0, 0],
      [6, 5, 5, 2, 0, 0],
      [4, 4, 6, 4, 0, 0],
      [2, 3, 6, 5, 2, 0],
      [0, 2, 6, 5, 4, 1],
      [0, 1, 4, 5, 5, 3],
      [0, 0, 3, 4, 6, 5],
      [0, 0, 1, 3, 6, 8],
      [0, 0, 0, 2, 5, 11],
      [0, 0, 0, 1, 3, 14],
      [0, 0, 0, 0, 2, 16],
      [0, 0, 0, 0, 1, 17],
      [0, 0, 0, 0, 0, 18],
      [0, 0, 0, 0, 0, 18],
      [0, 0, 0, 0, 0, 18],
      [0, 0, 0, 0, 0, 18],
    ];
    const palette = [WHITE, LIGHT_BLUE, CYAN, TEAL, BROWN_MID, BROWN];
    const colors: string[] = [];
    for (let r = 0; r < ROWS; r++) {
      const recipe = rowRecipes[r];
      const row: string[] = [];
      recipe.forEach((count, ci) => {
        for (let k = 0; k < count; k++) row.push(palette[ci]);
      });
      for (let j = row.length - 1; j > 0; j--) {
        const swap = Math.floor(Math.random() * (j + 1));
        [row[j], row[swap]] = [row[swap], row[j]];
      }
      colors.push(...row);
    }
    return colors;
  }, []); // empty deps = computed once, never again

  return (
    <section id="intro" className="min-h-screen pt-32 pb-40 bg-[#fdf7ff] relative overflow-hidden">
      {/* Lego Brick Background — uses memoized colors, never re-randomises */}
      <div
        className="absolute inset-0 z-0 pointer-events-none opacity-80 mix-blend-multiply"
        style={{ display: 'grid', gridTemplateColumns: 'repeat(18, 1fr)' }}
      >
        {brickColors.map((color, i) => (
          <div
            key={i}
            className="aspect-square lego-stud relative border border-black/10"
            style={{ backgroundColor: color }}
          />
        ))}
      </div>

      {/* Interactive Lego Stud Sparkles on Mouse Move */}
      <LegoSparkleBackground />

      {/* Darkness Gradient Overlay */}
      {/* TIP: To change the background transition color, modify the 'to-[#3E2B1E]' hex code below. */}
      {/* This color blends the Lego background into the dark Experience section. */}
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-b from-transparent to-[#3E2B1E] pointer-events-none z-10" />

      <div className="max-w-8xl mx-auto px-6 md:px-12 grid grid-cols-1 md:grid-cols-12 gap-12 items-center relative z-20">
        <div className="md:col-span-12 lg:col-span-8 space-y-12">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: false }}
            className="inline-block px-4 py-2 bg-[#ffeb3b] text-slate-900 font-bold rounded-lg shadow-[4px_4px_0px_0px_#fbc02d] border-2 border-slate-900 uppercase text-xs tracking-wider"
          >
            Electronics Enthusiast // ECE
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: false }}
            transition={{ delay: 0.1 }}
            className="space-y-4 relative"
          >
            {/* SVG Circuit Overlay — Desktop */}
            {!isMobile && (
              <svg
                className="absolute -inset-x-12 -inset-y-12 w-[calc(100%+6rem)] h-[calc(100%+8rem)] pointer-events-none z-20 overflow-visible"
                viewBox="0 0 1150 500"
                preserveAspectRatio="none"
              >
                <defs>
                  <filter id="glow-wire">
                    <feGaussianBlur stdDeviation="2.5" result="blur" />
                    <feComposite in="SourceGraphic" in2="blur" operator="over" />
                  </filter>
                </defs>
                <g className="transition-all duration-300" stroke="#080808" filter="url(#glow-wire)">
                  {/* Out of DANIEL (Right Side) → right → resistor → left → switch */}
                  <path d="M 1015,160 L 1350,160" fill="none" strokeWidth="6" strokeLinecap="round" />
                  {/* IEEE Resistor */}
                  <path d="M 1350,160 L 1350,185 L 1335,195 L 1365,205 L 1335,215 L 1365,225 L 1335,235 L 1365,245 L 1350,255 L 1350,280" fill="none" strokeWidth="6" strokeLinejoin="round" />
                  <path d="M 1350,280 L 1250,280" fill="none" strokeWidth="6" strokeLinecap="round" />
                  {/* Switch */}
                  <circle cx="1200" cy="280" r="5" fill="none" strokeWidth="4" />
                  <circle cx="1250" cy="280" r="5" fill="none" strokeWidth="4" />
                  <path d={isCircuitOn ? "M 1200,280 L 1250,280" : "M 1200,280 L 1235,255"} fill="none" strokeWidth="6" strokeLinecap="round" className="pointer-events-none" />
                  <rect x="1170" y="250" width="110" height="60" fill="transparent" stroke="none" className="pointer-events-auto cursor-pointer" onClick={toggleCircuit} role="button" aria-label="Toggle the circuit switch" />
                  {/* Switch → right end of red sentence / battery cap */}
                  <path d="M 1200,280 L 1035,280" fill="none" strokeWidth="6" strokeLinecap="round" />
                  {/* Left end of battery → up → left side of DANIEL */}
                  <path d="M 53,280 L 18,280 L 18,203 L 485,203 L 485,102" fill="none" strokeWidth="6" strokeLinecap="round" />
                </g>
              </svg>
            )}

            {/* SVG Circuit Overlay — Mobile
                  Layout (vertical loop):
                    SHINE
                    |wire down left|  DANIEL  |wire down right|
                        [switch]          [resistor]
                    |______ ASPIRING VLSI & EMBEDDED... ______|
              */}
            {isMobile && (
              <svg
                className="absolute inset-0 w-full pointer-events-none z-0 overflow-visible"
                viewBox="0 0 340 260"
                preserveAspectRatio="xMidYMid meet"
                style={{ height: '260px', top: '0', left: '0' }}
              >
                <defs>
                  <filter id="glow-wire-m">
                    <feGaussianBlur stdDeviation="1.5" result="blur" />
                    <feComposite in="SourceGraphic" in2="blur" operator="over" />
                  </filter>
                </defs>
                <g stroke="#080808" strokeLinecap="round" fill="none" filter="url(#glow-wire-m)">
                  {/* Left wire: down from left-end of DANIEL → to left of sentence */}
                  <path d="M 20,60 L 20,140" strokeWidth="4" />
                  {/* Right wire: down from right-end of DANIEL → to right of sentence */}
                  <path d="M 320,60 L 320,140" strokeWidth="4" />

                  {/* Switch — bottom left, between left wire and sentence */}
                  {/* terminal dots */}
                  <circle cx="20" cy="152" r="4" strokeWidth="3" />
                  <circle cx="20" cy="168" r="4" strokeWidth="3" />
                  {/* switch arm */}
                  <path
                    d={isCircuitOn ? "M 20,152 L 20,168" : "M 20,152 L 36,164"}
                    strokeWidth="4"
                    className="pointer-events-none"
                  />
                  {/* hitbox */}
                  <rect x="6" y="144" width="50" height="36" fill="transparent" stroke="none" className="pointer-events-auto cursor-pointer" onClick={toggleCircuit} role="button" aria-label="Toggle the circuit switch" />
                  {/* wire from switch down to sentence level */}
                  <path d="M 20,176 L 20,200" strokeWidth="4" />

                  {/* Resistor — bottom right, between right wire and sentence */}
                  <path d="M 320,140 L 320,148 L 311,153 L 329,158 L 311,163 L 329,168 L 311,173 L 329,178 L 320,183 L 320,200" strokeWidth="4" strokeLinejoin="round" />

                  {/* Bottom wire: left sentence end ← → right sentence end */}
                  <path d="M 20,200 L 320,200" strokeWidth="4" />
                </g>
              </svg>
            )}

            <h1 className={`font-sans font-black text-slate-900 leading-none tracking-tighter uppercase relative z-10 ${isMobile ? 'flex flex-col items-start text-6xl' : 'flex items-baseline whitespace-nowrap text-7xl md:text-9xl'}`}>
              <span className="relative inline-block shrink-0">
                <span className="relative z-10">
                  SHINE
                  <motion.div
                    className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent z-10"
                    initial={{ x: '-100%', opacity: 1 }}
                    whileInView={{
                      x: ['-100%', '60%'],
                      opacity: [1, 1, 0]
                    }}
                    viewport={{ once: false }}
                    transition={{
                      duration: 1.2,
                      times: [0, 0.6, 1],
                      repeat: 0,
                      repeatDelay: 2,
                      ease: "easeInOut"
                    }}
                  />
                  <motion.div
                    initial={{ opacity: 0 }}
                    whileInView={{ opacity: 1 }}
                    viewport={{ once: false }}
                    className="absolute inset-0 pointer-events-none"
                  >
                    {sparkleDelays.map((repeatDelay, i) => (
                      <motion.div
                        key={i}
                        className="absolute"
                        initial={{ scale: 0, opacity: 0, rotate: 0 }}
                        whileInView={{
                          scale: [0, 1.2, 0],
                          opacity: [0, 1, 0],
                          rotate: [0, 90, 180]
                        }}
                        viewport={{ once: false }}
                        transition={{
                          duration: 1.5,
                          repeat: Infinity,
                          repeatDelay,
                          delay: i * 0.2
                        }}
                        style={{
                          top: `${[10, 40, 80, 20, 70, 50][i]}%`,
                          left: `${[10, 85, 30, 75, 15, 60][i]}%`,
                        }}
                      >
                        {/* FIX: viewBox was "0 0 10 24", which cut the 24×24 star in half */}
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path d="M12 0L14.59 9.41L24 12L14.59 14.59L12 24L9.41 14.59L0 12L9.41 9.41L12 0Z" fill="#FACC15" />
                        </svg>
                      </motion.div>
                    ))}
                  </motion.div>
                </span>
              </span>
              <span
                className={`${isMobile ? 'text-[6rem] mt-1 ml-0' : 'ml-6 md:ml-12 text-9xl md:text-[15rem]'} normal-case font-cursive transition-all duration-300 tracking-[0.05em] -translate-y-1 ${isCircuitOn ? 'text-[#fbbf24] drop-shadow-[0_0_20px_#fddb3c]' : 'text-[#4a3f12]'}`}
                style={{
                  textShadow: isCircuitOn
                    ? '0 0 7px #fff, 0 0 10px #fff, 0 0 21px #fddb3c, 0 0 42px #fddb3c, 0 0 82px #fddb3c, 0 0 92px #fddb3c, 0 0 102px #fddb3c'
                    : 'none'
                }}
              >
                DANIEL
              </span>
            </h1>
            {/* Battery shape wrapping the red sentence */}
            {/* POSITIONING WRAPPER: change -translate-y-22 to move up/down, add ml-N to shift right */}
            <div className={`relative z-10 flex items-center ${isMobile ? 'mt-2' : '-translate-y-22'}`}>

              {/* MAIN BODY: border-2 = border thickness, px-8 = width padding, py-5 = height padding */}
              {/* bg-white/20 = transparency (20=very transparent, 60=more visible) */}
              <div className={`flex items-center border-3 border-slate-900/70 bg-white/40 ${isMobile ? 'px-4 py-3' : 'px-2 py-4'}`}>
                <p className={`font-bold text-[#e53935] uppercase font-sans tracking-tight ${isMobile ? 'text-base whitespace-normal leading-tight' : 'text-3xl md:text-4xl whitespace-nowrap'}`}>
                  Aspiring VLSI &amp; Embedded Systems Engineer
                </p>
              </div>

              {/* CAP NUB: sits OUTSIDE the body border so it protrudes visually */}
              {/* w-4 = nub width, h-10 = nub height (shorter than body = protrudes inward on top+bottom) */}
              {/* Change w-4→w-6 for wider nub, h-10→h-8 for more protrusion effect */}
              <div className={`border-3 border-slate-900/70 bg-white/20 self-center ${isMobile ? 'w-3 h-6' : 'w-4 h-10'}`} />

            </div>
          </motion.div>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: false }}
            transition={{ delay: 0.2 }}
            className="text-slate-800 text-lg md:text-2xl max-w-3xl font-medium leading-relaxed bg-white/40 p-6 md:p-8 rounded-3xl border-4 border-slate-900 shadow-[8px_8px_0px_0px_rgba(0,0,0,0.05)]"
          >
            Proactive electronics enthusiast who loves working on projects, gaining knowledge and practical skills, and building connections with like-minded people — helping shape a better community for electronics enthusiasts.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: false }}
            transition={{ delay: 0.3 }}
            className="flex flex-wrap gap-6 md:gap-8 pt-4"
          >
            <button
              onClick={() => scrollToSection('projects')}
              className="h-14 md:h-16 px-8 md:px-12 lego-button-3d text-white font-black flex items-center gap-4 uppercase tracking-widest text-base md:text-lg border-2 border-black/20 cursor-pointer"
            >
              <CircuitBoard className="w-6 h-6" />
              My Work
            </button>
            <a
              href={RESUME_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="h-14 md:h-16 px-8 md:px-12 lego-button-3d lego-button-3d-blue text-white font-black flex items-center gap-4 uppercase tracking-widest text-base md:text-lg border-2 border-black/20 cursor-pointer"
            >
              <DraftingCompass className="w-6 h-6" />
              Resume
            </a>
          </motion.div>
        </div>
      </div>

      {/* Narrative Quote Box — transition zone */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: false }}
        transition={{ delay: 0.3, duration: 0.6 }}
        className="absolute bottom-16 right-6 md:right-12 z-20 max-w-xs"
      >
        <div className="bg-[#1a1a1a]/85 border border-white/10 rounded-lg px-5 py-4 shadow-lg">
          <p className="text-white/80 text-sm leading-relaxed font-sans italic">
            It started with curiosity — making things was all I used to think about.
          </p>
        </div>
      </motion.div>

      {/* Scroll hint */}
      <motion.button
        type="button"
        onClick={() => scrollToSection('experience')}
        aria-label="Scroll to experiences"
        className="hidden md:flex absolute bottom-6 left-1/2 -translate-x-1/2 z-20 flex-col items-center gap-1 text-white/70 cursor-pointer"
        animate={{ y: [0, 6, 0] }}
        transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
      >
        <span className="text-[10px] uppercase tracking-[0.4em] font-bold">Scroll</span>
        <span className="w-5 h-8 rounded-full border-2 border-white/60 flex justify-center pt-1.5">
          <span className="w-1 h-2 rounded-full bg-white/80" />
        </span>
      </motion.button>
    </section>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// DETAIL MODAL
// This popup opens when you click any Experience or Project card.
// It blurs the background and shows an image slider + description.
//
// Props it receives:
//   item.title       → big heading in the modal
//   item.sub         → subtitle line (org name, tags, etc.)
//   item.desc        → short summary paragraph
//   item.details     → longer text. Put a blank line between paragraphs to split them.
//   item.images      → array of image / video / YouTube URLs for the slider
//   onClose          → called when the × button, the backdrop or Escape is used
//   theme            → 'modern' | 'minecraft'
// Slider: ← / → keys, the arrow buttons, the dots, or swipe on touch screens.
// ─────────────────────────────────────────────────────────────────────────────
type ModalItem = {
  title: string;
  sub: string;
  desc: string;
  details: string;
  images: (string | { src: string; fit: 'cover' | 'contain' })[];  // array of image paths/URLs with optional fit property
  img?: string;      // icon for experiences
  id?: string;       // tracking id for projects
  tags?: string[];   // descriptive tags for projects
  isFavorite?: boolean;  // mark as favorite project
  isWIP?: boolean;   // mark as work in progress
  highlight?: string;
  track?: 'Embedded' | 'VLSI';  // which fork road a NEW project joins (it always shows on ALL)
};

// FIX: `object-${fit}` was built at runtime, which Tailwind can't see when it scans for classes.
const FIT_CLASS = { cover: 'object-cover', contain: 'object-contain' } as const;

const DetailModal = ({ item, onClose, theme = 'modern' }: { item: ModalItem; onClose: () => void; theme?: 'modern' | 'minecraft'; key?: string }) => {
  const [slide, setSlide] = useState(0);
  const count = item.images.length;
  const go = useCallback((dir: number) => {
    if (count > 1) setSlide(s => (s + dir + count) % count);
  }, [count]);

  // Keyboard: Escape closes, arrows change slide
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose, go]);

  // FIX: the page behind the modal used to keep scrolling. Lock it while open
  // (and pad for the scrollbar so the page doesn't jump sideways).
  useEffect(() => {
    const body = document.body;
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    const prev = { overflow: body.style.overflow, paddingRight: body.style.paddingRight };
    body.style.overflow = 'hidden';
    if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;
    return () => { body.style.overflow = prev.overflow; body.style.paddingRight = prev.paddingRight; };
  }, []);

  const prev = (e: React.MouseEvent) => { e.stopPropagation(); go(-1); };
  const next = (e: React.MouseEvent) => { e.stopPropagation(); go(1); };

  const isMinecraft = theme === 'minecraft';
  const paragraphs = item.details.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);

  return (
    <motion.div
      className="fixed inset-0 z-[200] flex items-center justify-center p-3 md:p-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
    >
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />

      <motion.div
        className={`relative z-10 w-full max-w-6xl max-h-[90vh] md:max-h-[85vh] flex flex-col md:flex-row overflow-hidden shadow-2xl ${isMinecraft
          ? 'bg-[#3d2b1f] border-x-[12px] border-b-[12px] border-[#2d1f14] font-minecraft'
          : 'bg-[#0d0d0d] border border-emerald-500/30 rounded-lg'
          }`}
        initial={{ scale: 0.92, opacity: 0, y: 24 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.92, opacity: 0, y: 24 }}
        transition={{ type: 'spring', stiffness: 300, damping: 28 }}
        onClick={e => e.stopPropagation()}
      >
        {/* Minecraft Top Bar (Grass) */}
        {isMinecraft && (
          <div className="absolute top-0 left-0 right-0 h-12 bg-[#5d8a3c] border-b-8 border-[#4d7232] z-20 flex items-center px-4">
            <div className="flex gap-1">
              <div className="w-4 h-4 bg-white/10" />
              <div className="w-2 h-2 bg-white/20" />
            </div>
          </div>
        )}

        {/* Close button */}
        <button
          onClick={onClose}
          className={`absolute top-2 right-4 z-30 transition-colors text-3xl font-bold leading-none cursor-pointer ${isMinecraft ? 'text-white hover:text-[#ffeb3b] [text-shadow:2px_2px_0px_#000]' : 'text-white/40 hover:text-white'
            }`}
          aria-label="Close"
        >×</button>

        {/* Spacer for Minecraft Header */}
        {isMinecraft && <div className="md:hidden h-12 w-full shrink-0" />}

        {/* Minecraft Dirt Texture Overlay for Exp section */}
        {isMinecraft && (
          <div className="absolute inset-x-0 bottom-0 top-12 opacity-40 pointer-events-none mix-blend-multiply" style={{
            backgroundImage: `url('https://www.transparenttextures.com/patterns/dark-matter.png')`,
            backgroundSize: '256px 256px'
          }} />
        )}

        {/* ── LEFT COLUMN: Text Content ── */}
        <div className={`w-full md:w-[55%] shrink md:shrink-0 min-h-0 p-6 md:p-8 overflow-y-auto flex flex-col md:justify-center space-y-4 relative z-10 order-2 md:order-1 ${isMinecraft ? 'md:pt-16 md:border-r-8 border-[#2d1f14]' : 'md:border-r border-white/5'
          }`}>
          <div>
            <h2 className={`text-2xl md:text-3xl font-black uppercase tracking-tight leading-tight pr-8 ${isMinecraft ? 'text-[#ffeb3b] [text-shadow:3px_3px_0px_rgba(0,0,0,0.5)]' : 'text-white font-sans'
              }`}>
              {item.title}
              {item.isWIP && <span className="ml-3 align-middle text-xs font-bold tracking-wider text-amber-400 border border-amber-500/60 bg-amber-500/15 px-2 py-0.5 rounded">WIP</span>}
            </h2>
            <p className={`text-sm uppercase tracking-widest mt-2 ${isMinecraft ? 'text-white/80 font-minecraft' : 'text-emerald-400 font-mono'
              }`}>
              {item.sub}
            </p>
            {!isMinecraft && item.tags && item.tags.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-4">
                {item.tags.map(tag => (
                  <span key={tag} className="text-[10px] px-2.5 py-1 border border-emerald-500/30 bg-emerald-950/40 text-emerald-400/80 uppercase font-mono font-bold rounded">{tag}</span>
                ))}
              </div>
            )}
          </div>
          <p className={`text-base leading-relaxed ${isMinecraft ? 'text-stone-300 font-minecraft' : 'text-white/70 font-sans'
            }`}>
            {item.desc}
          </p>
          <div className={`text-base leading-relaxed border-t pt-4 space-y-4 ${isMinecraft ? 'text-stone-400 border-white/10 font-minecraft' : 'text-white/50 border-white/5 font-sans'
            }`}>
            {paragraphs.map((p, i) => <p key={i}>{p}</p>)}
          </div>
        </div>

        {/* ── RIGHT COLUMN: Image / Video Slider ── */}
        <div className={`w-full md:w-[45%] shrink-0 flex flex-col items-center justify-center p-4 relative z-10 order-1 md:order-2 ${isMinecraft ? 'bg-black/20 md:pt-16' : 'bg-black/40'
          }`}>
          <div className={`relative w-full aspect-[4/3] overflow-hidden bg-black/60 shadow-inner ${isMinecraft ? 'border-4 border-[#2d1f14]' : 'rounded-xl border border-white/5'
            }`}>
            {count > 0 ? (
              (() => {
                const imgData = item.images[slide];
                const src = typeof imgData === 'string' ? imgData : imgData.src;
                const fit = typeof imgData === 'string' ? 'cover' : imgData.fit;
                const isVideo = /\.(mp4|webm|ogg|mov)$/i.test(src);
                // Detect YouTube URLs and extract video ID
                const ytMatch = src.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|watch\?v=|shorts\/))([\w-]+)/);
                return ytMatch ? (
                  <iframe
                    key={slide}
                    src={`https://www.youtube.com/embed/${ytMatch[1]}?rel=0`}
                    title={`${item.title} video`}
                    className="w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    style={{ border: 'none' }}
                  />
                ) : isVideo ? (
                  <video
                    key={slide}
                    src={src}
                    className={`w-full h-full ${FIT_CLASS[fit]}`}
                    controls
                    playsInline
                    loop
                  />
                ) : (
                  // Images can be swiped left/right on touch screens.
                  <motion.img
                    key={slide}
                    src={src}
                    alt={`${item.title} — ${slide + 1} of ${count}`}
                    draggable={false}
                    className={`w-full h-full ${FIT_CLASS[fit]} touch-pan-y`}
                    initial={{ opacity: 0, scale: 1.05 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.4 }}
                    drag={count > 1 ? 'x' : false}
                    dragConstraints={{ left: 0, right: 0 }}
                    dragElastic={0.25}
                    onDragEnd={(_, info) => { if (info.offset.x < -60) go(1); else if (info.offset.x > 60) go(-1); }}
                    onError={e => { (e.target as HTMLImageElement).src = 'https://placehold.co/600x450/111/10b981?text=Image+Coming+Soon'; }}
                  />
                );
              })()
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-white/30">
                <CircuitBoard className="w-10 h-10 text-emerald-500/40" />
                <span className="uppercase text-[10px] tracking-[0.3em] font-bold">Preview coming soon</span>
              </div>
            )}

            {count > 1 && (
              <>
                <button onClick={prev} aria-label="Previous" className={`absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center transition-colors cursor-pointer z-10 ${isMinecraft ? 'bg-[#3d2b1f] border-2 border-[#2d1f14] text-white hover:bg-[#523d2d]' : 'bg-black/50 hover:bg-emerald-500/80 text-white rounded-full'
                  }`}>‹</button>
                <button onClick={next} aria-label="Next" className={`absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center transition-colors cursor-pointer z-10 ${isMinecraft ? 'bg-[#3d2b1f] border-2 border-[#2d1f14] text-white hover:bg-[#523d2d]' : 'bg-black/50 hover:bg-emerald-500/80 text-white rounded-full'
                  }`}>›</button>
              </>
            )}
          </div>

          {/* FIX: these used to show "1 / 0" and an empty dot row when a project had no media */}
          {count > 1 && (
            <>
              <div className="flex flex-wrap justify-center gap-2 mt-3">
                {item.images.map((_, i) => (
                  <button key={i} onClick={(e) => { e.stopPropagation(); setSlide(i); }} aria-label={`Show item ${i + 1}`}
                    className={`w-2 h-2 transition-all cursor-pointer ${isMinecraft
                      ? (i === slide ? 'bg-[#ffeb3b] scale-125' : 'bg-white/10')
                      : `rounded-full ${i === slide ? 'bg-emerald-400 scale-125' : 'bg-white/20'}`
                      }`}
                  />
                ))}
              </div>
              <p className={`text-[10px] uppercase tracking-widest mt-2 ${isMinecraft ? 'text-[#ffeb3b]/60' : 'text-white/20'
                }`}>
                {slide + 1} / {count}
              </p>
            </>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};


// ── ADDING A NEW EXPERIENCE ──
//   Copy one object below and paste it at the END of the list. It is placed on the red trail automatically.
//   (Keep the old ones in the same order: the first five are matched to cards placed by hand.)
//   In `details`, a blank line (\n\n) starts a new paragraph in the popup.
const EXPERIENCES: ModalItem[] = [
  {
    title: 'Hardware Internship',
    sub: '@Magnum Technology Center, Dubai',
    img: '/pictures/UI_Elements/redstone.png',
    desc: 'Focused on PLC programming and gained exposure to industrial safety standards in JAFZA, Dubai (May–June 2025).',
    details: 'During this internship I worked in the production department of Magnum Technology Center, under the mentorship of Mr. Kumaraguru Kesavan, a senior PLC engineer with years of experience. Under him I learned the basics of ladder logic programming, then emulated an Allen-Bradley (Rockwell) PLC using Studio 5000 and Studio 5000 Logix Emulate.\n\nAfter learning the basics, I moved on to writing programs such as a sequential traffic light, a temperature-controlled fan, and automatic tank refilling. During the training I was also exposed to the safety standards followed by systems deployed in hazardous locations like oil fields — mainly intrinsic-safety barriers (like Zener barriers) and standards such as the IEC safety standards.',
    images: [
      { src: '/pictures/MC_section/hardware internship/1.jpeg', fit: 'cover' },
      { src: '/pictures/MC_section/hardware internship/2.jpeg', fit: 'cover' },
      { src: '/pictures/MC_section/hardware internship/3.jpeg', fit: 'contain' },
      { src: 'https://youtu.be/NS4uehionAQ', fit: 'cover' },
      { src: 'https://youtu.be/lLPZa5bcymY', fit: 'cover' },
      { src: '/pictures/MC_section/hardware internship/6.jpeg', fit: 'cover' },
      { src: 'https://youtu.be/UgoDZ8qMvY4', fit: 'cover' },
      { src: '/pictures/MC_section/hardware internship/8.jpeg', fit: 'cover' },
      { src: '/pictures/MC_section/hardware internship/9.mp4', fit: 'cover' },
      { src: '/pictures/MC_section/hardware internship/10.jpeg', fit: 'cover' },
    ],
  },
  {
    title: 'Vegathon — Organizer',
    sub: '@ECE Dept & C-DAC',
    img: '/pictures/UI_Elements/torch.png',
    desc: 'Helped organize a national-level hackathon, CarbonX, in collaboration with C-DAC.',
    details: 'I was the track in-charge for Vegathon, a 42-hour hackathon held as part of CarbonX 2026, where participants built projects using the indigenous ARIES boards. During this time I realized that organizing events is something I really enjoy — it gives me the chance to give back to the community and spread the love of electronics.\n\nI coordinated with sponsors and mentors to make sure participants had a smooth experience, and the feedback we collected afterwards showed us where we can improve. This hackathon showed me that there are people just like me who will happily give up a night\'s sleep to bring something to life. Overall it was a great learning experience, and it was fulfilling to know we pulled off something everyone loved.',
    images: [
      { src: '/pictures/MC_section/vegathon/1.jpeg', fit: 'cover' },
      { src: '/pictures/MC_section/vegathon/3.jpeg', fit: 'cover' },
      { src: '/pictures/MC_section/vegathon/4.jpeg', fit: 'cover' },
      { src: '/pictures/MC_section/vegathon/5.jpeg', fit: 'cover' },
      { src: '/pictures/MC_section/vegathon/6.jpeg', fit: 'cover' },
      { src: '/pictures/MC_section/vegathon/7.JPG', fit: 'cover' },
    ],
  },
  {
    title: 'Media Member',
    sub: '@RSET Media Team',
    img: '/pictures/UI_Elements/Repeater.png',
    desc: 'Captured various college events and coordinated technical media infrastructure for major celebrations.',
    details: 'Covered 10+ college events, including Confluence, Bharatham (the art festival), many IEDC and GDSC events, celebrations and more. Along the way I learned a lot about storytelling and capturing the essence of each event, with seniors teaching me how to handle a camera and the responsibilities that come with being part of the RSET Media Team.',
    images: [
      { src: '/pictures/MC_section/media/1.jpg', fit: 'cover' },
      { src: '/pictures/MC_section/media/2.jpg', fit: 'contain' },
      { src: '/pictures/MC_section/media/3.JPG', fit: 'cover' },
      { src: '/pictures/MC_section/media/4.JPG', fit: 'contain' },
      { src: '/pictures/MC_section/media/5.jpeg', fit: 'contain' },
    ],
  },
  {
    title: 'Technical Coord & Organizing',
    sub: '@Electronauts',
    img: '/pictures/UI_Elements/comparator.png',
    desc: 'Organized many technical and non-technical events, many of them during activity hours.',
    details: 'During my tenure on the tech team of the Electronauts Execom (2025–2026), I helped host, manage and lead multiple events — from designing problem statements to sourcing components to managing teams. Electronauts gave me the opportunity to explore the world of technical coordination. I also got to meet and work with many juniors who will be the future of the club, carrying forward the love for electronics.',
    images: [
      { src: '/pictures/MC_section/organizing_volunteering/1.JPG', fit: 'cover' },
      { src: '/pictures/MC_section/organizing_volunteering/2.JPG', fit: 'cover' },
      { src: '/pictures/MC_section/organizing_volunteering/3.JPG', fit: 'cover' },
      { src: '/pictures/MC_section/organizing_volunteering/4.JPG', fit: 'contain' },
      { src: '/pictures/MC_section/organizing_volunteering/5.jpeg', fit: 'cover' },
      { src: '/pictures/MC_section/organizing_volunteering/6.JPG', fit: 'contain' },
      { src: '/pictures/MC_section/organizing_volunteering/7.jpeg', fit: 'cover' },
      { src: '/pictures/MC_section/organizing_volunteering/8.jpg', fit: 'contain' },
      { src: '/pictures/MC_section/organizing_volunteering/9.jpg', fit: 'cover' },
    ],
  },
  {
    title: 'GIS-Mapathon',
    sub: '@NeST Digital & RSET',
    img: '/pictures/UI_Elements/piston.png',
    desc: 'Competed in a GIS Mapathon hosted by NeST Digital and RSET — 1st in story mapping, top 9 overall.',
    details: 'In January 2026 I took part in my first-ever hackathon, a mapathon hosted by RSET in collaboration with NeST Digital. We chose arguably the hardest problem statement of the bunch: pavement extraction from satellite imagery. Even though we had no idea how to use QGIS or how to run an AI model on a laptop GPU, we spent the first day learning everything we needed and getting a solid understanding of what the project required.\n\nWe then started training on small datasets to prove the concept, but the limited data and the laptop GPU held back our progress. We came 1st in story mapping (a sub-competition) and placed in the top 9 of the main mapathon. The event showed what we can do when we put our minds to it, no matter the challenge.',
    images: [
      { src: '/pictures/MC_section/mapathon/1.jpeg', fit: 'cover' },
      { src: '/pictures/MC_section/mapathon/2.JPG', fit: 'cover' },
      { src: '/pictures/MC_section/mapathon/3.JPG', fit: 'cover' },
      { src: '/pictures/MC_section/mapathon/4.jpeg', fit: 'cover' },
      { src: '/pictures/MC_section/mapathon/5.jpeg', fit: 'cover' },
      { src: '/pictures/MC_section/mapathon/6.jpg', fit: 'cover' },
    ],
  },
];

// ── ADDING A NEW PROJECT ──
//   Copy one object below, give it a new id (ECE_013, ECE_014...) and set track: 'Embedded' or 'VLSI'.
//   It shows on the ALL road and on its track's road, placed automatically in the biggest gap.
//   To nudge a card by hand, use the layout editor and re-export (hand-placed cards always win).
//   tags: one string PER tag, e.g. ['ESP32', 'Audio'] — not ['ESP32, Audio'].
const PROJECTS: ModalItem[] = [
  {
    title: 'Audio Spectrum Analyzer', id: 'ECE_001', tags: ['Analog', 'Filters', 'DSP', 'Op-Amps'],
    sub: 'ECE_001 // Analog & DSP',
    highlight: 'border-amber-400',
    isFavorite: true,
    desc: '2-band audio spectrum analyzer with real-time audio visualization.',
    details: 'Designed and built a 2-band audio spectrum analyzer using op-amps, band-pass filters and an LM386 audio amplifier. The two bands are bass (100 Hz) and treble (1 kHz). Audio is captured through a 3.5 mm jack, filtered by active band-pass filters and amplified to drive the LEDs; the signal then passes through a comparator array built from LM324 ICs. The final design is housed in a custom cardboard enclosure with a knob to control the speaker volume.',
    images: [
      { src: '/pictures/Projects/Spectrum_Analyzer/Demo2_1.mp4', fit: 'cover' },
      { src: '/pictures/Projects/Spectrum_Analyzer/final_2.jpeg', fit: 'cover' },
      { src: '/pictures/Projects/Spectrum_Analyzer/demo1_3.mp4', fit: 'cover' },
      { src: '/pictures/Projects/Spectrum_Analyzer/assembly_4.jpeg', fit: 'cover' },
      { src: '/pictures/Projects/Spectrum_Analyzer/testing_5.jpeg', fit: 'cover' },
    ],
  },
  {
    title: '4-Bit Binary Adder', id: 'ECE_002', tags: ['Hardware', 'Transistors', 'Arithmetic Circuits'],
    sub: 'ECE_002 // Discrete Logic',
    desc: '4-bit binary adder built only from discrete transistors, showing arithmetic at the transistor level.',
    details: 'Implemented NAND-NAND logic using BC547 NPN transistors on a breadboard. Using that, we built a full 1-bit binary adder from transistors alone, then cascaded four of these 1-bit adder cells to get 4-bit addition with carry propagation. The output was verified by checking the binary values of the inputs against the outputs. A custom cardboard box leaves the circuitry exposed, so the build looks more aesthetic and shows off the discrete design.',
    images: [
      { src: '/pictures/Projects/BinaryAdder/demo.mp4', fit: 'cover' },
      { src: '/pictures/Projects/BinaryAdder/final.jpeg', fit: 'cover' },
    ],
  },
  {
    title: 'Robotic Arm Sim', id: 'ECE_003', tags: ['Simulation', 'ROS2', 'Gazebo', 'RViz'],
    sub: 'ECE_003 // Robotics',
    desc: 'Simulation of a robotic arm controlled by the user through a manual interface.',
    details: 'Built a URDF model of a 6-DOF robot arm and simulated it in RViz as part of my Honours course in ROS. ROS 2 was still fairly new at the time, so we ran into many issues understanding and writing the code and the file structure needed. After a lot of deliberation we switched to ROS 2 Iron, which got the simulation up and running quickly, and we set up a publisher (with sliders) and subscriber model to control the arm. The project was a great introduction to the ROS ecosystem and to working with robotic simulations.',
    images: [
      { src: '/pictures/Projects/RoboticArm/Demo1.mp4', fit: 'cover' },
      { src: '/pictures/Projects/RoboticArm/Demo2.mp4', fit: 'cover' },
    ],
  },
  {
    title: 'Freq Multiplier', id: 'ECE_004', tags: ['CD4046', 'PLL'],
    sub: 'ECE_004 // Analog',
    desc: 'Signal synthesis and frequency multiplier circuit built on a phase-locked loop (PLL).',
    details: 'Used the CD4046 PLL IC with a CD4017 divide-by-N counter in the feedback loop to achieve integer frequency multiplication (×2 to ×9). The device can take its input in two ways — an internally generated signal or an external one — selected with a toggle switch. A 555 timer in astable mode generates a 1.1 kHz square wave, which goes into the PLL; the CD4017 divides the output frequency by N and feeds it back to the PLL, so the PLL output is the multiplied frequency.\n\nThe circuit was tested with an Arduino to verify the output frequency for each value of N, showing stable multiplication across the whole range. The final design was assembled in a custom 3D-printed case with every terminal clearly labelled.',
    images: [
      { src: '/pictures/Projects/FrequencyMultiplier/final_1.jpeg', fit: 'cover' },
      { src: '/pictures/Projects/FrequencyMultiplier/test_2.jpeg', fit: 'cover' },
      { src: '/pictures/Projects/FrequencyMultiplier/ckt_3.jpeg', fit: 'contain' },
      { src: '/pictures/Projects/FrequencyMultiplier/case.jpg', fit: 'contain' },
    ],
  },
  {
    title: 'D Flip-Flop — Cadence', id: 'ECE_005', tags: ['Cadence', 'CMOS', 'VLSI'],
    sub: 'ECE_005 // Transistor-Level VLSI',
    desc: 'Design and simulation of a CMOS D flip-flop in Cadence Virtuoso.',
    details: 'Designed a D flip-flop in CMOS technology using Cadence Virtuoso. The design uses a master-slave configuration with transmission gates and inverters to get the flip-flop behaviour. Running the simulation taught me the basic steps of designing any circuit in Cadence, including the rules for choosing NMOS and PMOS transistor dimensions.',
    images: [
      { src: '/pictures/Projects/DFlipFlop/flipflop_1.png', fit: 'cover' },
      { src: '/pictures/Projects/DFlipFlop/test_2.png', fit: 'cover' },
      { src: '/pictures/Projects/DFlipFlop/nand_3.png', fit: 'cover' },
      { src: '/pictures/Projects/DFlipFlop/not_4.png', fit: 'cover' },
      { src: '/pictures/Projects/DFlipFlop/result_5.png', fit: 'cover' },
    ],
  },
  {
    title: 'BT RC Car Control', id: 'ECE_006', tags: ['Arduino', 'Bluetooth', 'LCD', 'Power Systems'],
    sub: 'ECE_006 // Embedded',
    isFavorite: true,
    desc: 'Bluetooth-controlled RC car with a real-time LCD that adds some personality to the mix.',
    details: 'Designed around an Arduino Uno and an HC-05 Bluetooth module, with motor control through an L298N H-bridge. A 16×2 LCD shows two eyes that give the car a cute personality and indicate its direction. An Android app sends commands over Bluetooth; the Uno receives and parses each command and performs the requested action.\n\nOnce the core logic was done, I built the car\'s power system over several iterations, learning about back-EMF and the current requirements of the motors, servos and LCD to improve the design.',
    images: [
      { src: '/pictures/Projects/BT_car/final.jpg', fit: 'cover' },
      { src: '/pictures/Projects/BT_car/inside1.jpeg', fit: 'cover' },
      { src: '/pictures/Projects/BT_car/inside2.jpeg', fit: 'cover' },
      { src: '/pictures/Projects/BT_car/withoutchassie.jpeg', fit: 'cover' },
    ],
  },
  {
    title: 'RISC Processor', id: 'ECE_007', tags: ['VLSI', 'SystemVerilog', 'HDL'],
    sub: 'ECE_007 // Digital Design',
    desc: 'Design and simulation of a RISC processor architecture with full testbench verification.',
    details: 'Implemented a simplified RISC processor in Verilog HDL with a custom instruction set. Designed and verified the individual modules (ALU, register file, control unit), then integrated them into a full datapath, simulated with a complete testbench.',
    images: [
      { src: 'https://youtu.be/DztMJs0Imeo', fit: 'cover' },
      { src: '/pictures/Projects/RISC_processor/designandtest_1.jpg', fit: 'cover' },
      { src: '/pictures/Projects/RISC_processor/dut_2.jpg', fit: 'cover' },
      { src: '/pictures/Projects/RISC_processor/result_3.jpg', fit: 'cover' },
    ],
  },
  {
    title: 'ESP32-Walkman', id: 'ECE_008', tags: ['ESP32', 'Audio', 'Embedded Systems'],
    sub: 'ECE_008 // Embedded Audio',
    isFavorite: true,
    isWIP: true,
    desc: 'A portable music player built around the ESP32, with three ways to play music and multiple playback options.',
    details: 'The device has three audio outputs: earphone (aux) mode, speaker mode and Bluetooth mode. I\'m currently working on Bluetooth mode, which is running into brownout and RAM issues on the ESP32.',
    images: [
      { src: '/pictures/Projects/walkman/wepod_demo.mp4', fit: 'cover' },
      { src: '/pictures/Projects/walkman/wepod1.jpeg', fit: 'cover' },
      { src: '/pictures/Projects/walkman/wepod2.jpeg', fit: 'cover' },
    ],
  },
  {
    title: 'LUMINO - Spotify Controller Lamp', id: 'ECE_009', tags: ['ESP32', 'APIs', 'Power Planning', 'Everyday Electronics'],
    sub: 'ECE_009 // Comfort & Convenience',
    highlight: 'border-amber-400',
    isFavorite: true,
    track: 'Embedded',
    desc: 'Custom-built Spotify controller, desk lamp and Pomodoro timer in one.',
    details: 'This lamp is linked to my Spotify account through the Spotify API, so it can play/pause and control the volume. It also controls an LED or LED array (the lamp part) independently, and has a built-in Pomodoro timer so you don\'t need to set an alarm on your phone. All the electronics are done; only the 3D-printed case and final assembly are left. The ultimate study/desk accessory.',
    images: [
      { src: '/pictures/Projects/lumino/3dmodel1.png', fit: 'contain' },
      { src: '/pictures/Projects/lumino/lumino4.jpeg', fit: 'contain' },
      { src: '/pictures/Projects/lumino/lumino3.jpeg', fit: 'contain' },
      { src: '/pictures/Projects/lumino/3dmodel2.png', fit: 'contain' },
      { src: '/pictures/Projects/lumino/lumino1.jpeg', fit: 'contain' },
    ],
  },
  {
    title: 'Ouroboros: Bio-Inspired Snake Robot', id: 'ECE_010', tags: ['Raspberry Pi Pico', 'ESP32', 'MPU6050'],
    sub: 'ECE_010 // Robotics',
    highlight: 'border-amber-400',
    track: 'Embedded',
    desc: 'Developed a semi-functional proof-of-concept prototype of a helical snake robot.',
    details: 'Developed a bio-inspired helical snake robot for autonomous navigation in confined and irregular terrain, featuring three articulated segments and five geared motors with integrated IMU sensing. Implemented UART-based control and a web dashboard for real-time monitoring and manoeuvring.',
    images: [
      { src: '/pictures/Projects/ouroborus/dashboard_view_3.jpeg', fit: 'cover' },
      { src: '/pictures/Projects/ouroborus/electronics_prototype_actual.jpeg', fit: 'contain' },
      { src: '/pictures/Projects/ouroborus/model1.png', fit: 'contain' },
      { src: '/pictures/Projects/ouroborus/jointcap.png', fit: 'cover' },
      { src: '/pictures/Projects/ouroborus/joint_full_assembly.jpeg', fit: 'contain' },
      { src: '/pictures/Projects/ouroborus/system_block_diagram_actual.jpeg', fit: 'contain' },
    ],
  },
  {
    title: '8 Bit ALU', id: 'ECE_011', tags: ['RTL to GDS', 'Cadence', 'Vivado'],
    sub: 'ECE_011 // Digital VLSI',
    highlight: 'border-amber-400',
    track: 'VLSI',
    isWIP: true,
    desc: '8-bit ALU with status flags and core arithmetic/logic operations.',
    details: 'Work in progress. The RTL is written and tested; next up are LVS, DRC and QRC checks with OpenROAD for the full implementation, and I\'m also planning transient analysis in Cadence. The ALU supports shifting, logical operations (AND, OR, XOR), status flags (zero, carry, overflow, negative) and arithmetic (addition and subtraction; multiplication and division are optional since they are much larger).',
    // Add screenshots here when you have them, e.g. { src: '/pictures/Projects/alu/rtl_sim.png', fit: 'contain' }.
    // (The old entries pointed at the folder itself, which showed two broken images.)
    images: [],
  },
  {
    title: 'EEG-Based Seizure Detection on Edge Hardware', id: 'ECE_012', tags: ['Raspberry Pi 5', 'ADS1299', 'Biomedical'],
    sub: 'ECE_012 // Edge AI',
    highlight: 'border-amber-400',
    track: 'Embedded',
    isFavorite: true,
    isWIP: true,
    desc: 'Lightweight TCN model that classifies seizure stages from EEG data, running on edge hardware.',
    details: 'Work in progress. Developing an efficient system that processes raw EEG data, feeds it to a lightweight TCN model using depthwise-separable convolutions, and shows the result on a dashboard — all running on edge hardware.',
    images: [
      { src: '/pictures/Projects/mainproj/eeg_tcn_best_weights.png', fit: 'contain' },
    ],
  },
];

const TrailWrapper = () => {
  const [active, setActive] = useState<{ item: ModalItem; theme: 'modern' | 'minecraft' } | null>(null);
  const open = useCallback((item: unknown, theme: 'modern' | 'minecraft') => {
    setActive({ item: item as ModalItem, theme });
    unlockAdvancement({ id: 'first-open', title: 'Curious Engineer', desc: 'Opened a checkpoint for a closer look', icon: '/pictures/UI_Elements/book.png' });
  }, []);
  const close = useCallback(() => setActive(null), []);
  return (
    <>
      <TrailSection experiences={EXPERIENCES} projects={PROJECTS} onOpen={open} />
      {/* FIX: AnimatePresence has to sit OUTSIDE the modal for its close animation to play */}
      <AnimatePresence>
        {active && <DetailModal key={active.item.title} item={active.item} theme={active.theme} onClose={close} />}
      </AnimatePresence>
    </>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// SKILLS SECTION
// ─────────────────────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────
// HAMMER & ANVIL
// The anvil stays still; the whole hammer is ONE piece that swings around the bottom end of its handle.
// When the head lands on the anvil, a few sparks pop out and fall onto the card row below.
// Everything runs on one CSS loop (LOOP seconds), so the hit and the sparks are always in sync.
// Tweak: S = overall size, LOOP = seconds per swing, FALL = how far sparks drop to reach the cards.
// ─────────────────────────────────────────────────────────────────────────────
const HammerAnvil = () => {
  const S = 1.15;      // scale (1 = native pixel size)
  const LOOP = 1.6;    // seconds per swing
  const SHIFT = 70;    // px the whole scene is moved DOWN (raise this if the top of the hammer gets cut off)
  // How far the sparks drop (at S=1): from the strike point to the top of the cards, which start 80px below the heading.
  const FALL = 229 + (80 - SHIFT) / S - 163 + 3;
  const sparks = [
    { dx: -70, up: -26, d: 0 }, { dx: -42, up: -38, d: 0.02 }, { dx: -18, up: -30, d: 0.01 },
    { dx: 14, up: -34, d: 0.03 }, { dx: 40, up: -24, d: 0.015 }, { dx: 66, up: -30, d: 0.025 },
    { dx: -56, up: -16, d: 0.035 }, { dx: 52, up: -14, d: 0.005 },
  ];
  return (
    <div
      aria-hidden
      className="hidden xl:block absolute right-0 pointer-events-none"
      style={{ width: 168 * S, height: 229 * S, bottom: -SHIFT }}
    >
      <style>{`
        @keyframes ha-swing {
          0%   { transform: rotate(-8deg);  animation-timing-function: ease-in-out; }
          35%  { transform: rotate(-1deg);  animation-timing-function: ease-in; }
          55%  { transform: rotate(-65deg); animation-timing-function: ease-out; }
          62%  { transform: rotate(-50deg); animation-timing-function: ease-in-out; }
          100% { transform: rotate(-8deg); }
        }
        @keyframes ha-spark-x {
          0%, 55% { transform: translateX(0); animation-timing-function: ease-out; }
          92%, 100% { transform: translateX(var(--dx)); }
        }
        @keyframes ha-spark-y {
          0%, 55% { transform: translateY(0); opacity: 0; animation-timing-function: ease-out; }
          56% { opacity: 1; }
          63% { transform: translateY(var(--up)); opacity: 1; animation-timing-function: ease-in; }
          92% { transform: translateY(var(--fall)); opacity: 1; }
          100% { transform: translateY(var(--fall)); opacity: 0; }
        }
        @keyframes ha-flash {
          0%, 54% { opacity: 0; transform: scale(0.4); }
          56% { opacity: 1; transform: scale(1); }
          64%, 100% { opacity: 0; transform: scale(1.6); }
        }
      `}</style>

      {/* everything inside is laid out at native size, then scaled as one piece */}
      <div style={{ position: 'absolute', left: 0, top: 0, width: 168, height: 229, transform: `scale(${S})`, transformOrigin: 'top left' }}>
        {/* anvil (stationary) */}
        <img src="/pictures/UI_Elements/anvil.png" alt="" draggable={false}
          style={{ position: 'absolute', left: 0, top: 161, width: 141, height: 68, imageRendering: 'pixelated', filter: 'drop-shadow(0 0 8px rgba(16,185,129,0.25))' }} />

        {/* hammer: one piece, pivoting about the bottom end of the handle, which is at (95,96) inside the 110x106 image */}
        <img src="/pictures/UI_Elements/hammer.png" alt="" draggable={false}
          style={{
            position: 'absolute', left: 58, top: 0, width: 110, height: 106, imageRendering: 'pixelated',
            transformOrigin: '95px 96px',
            animation: `ha-swing ${LOOP}s infinite`,
          }} />

        {/* impact flash + sparks (start at the strike point, about (74,163)) */}
        <div style={{ position: 'absolute', left: 74, top: 163, width: 0, height: 0 }}>
          <div style={{
            position: 'absolute', left: -14, top: -14, width: 28, height: 28, borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(255,240,170,0.95) 0%, rgba(255,160,40,0.5) 45%, transparent 70%)',
            animation: `ha-flash ${LOOP}s infinite`,
          }} />
          {sparks.map((sp, i) => (
            <div key={i} style={{
              position: 'absolute', left: 0, top: 0,
              ['--dx' as any]: `${sp.dx}px`,
              animation: `ha-spark-x ${LOOP}s infinite`,
              animationDelay: `${sp.d}s`,
            }}>
              <div style={{
                width: 3, height: 3, marginLeft: -1, marginTop: -1,
                background: i % 3 === 0 ? '#fff3b0' : i % 3 === 1 ? '#ffb02e' : '#ff7a1a',
                boxShadow: '0 0 4px rgba(255,170,40,0.9)',
                ['--up' as any]: `${sp.up}px`,
                ['--fall' as any]: `${FALL}px`,
                animation: `ha-spark-y ${LOOP}s infinite`,
                animationDelay: `${sp.d}s`,
              }} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const InterestsSection = () => {
  const skillCategories = [
    {
      title: 'HARDWARE',
      icon: <Cpu className="w-12 h-12" />,
      skills: [
        'soldering',
        'PCB design',
        'circuit debugging',
        'embedded systems',
        'PLC programming'
      ]
    },
    {
      title: 'SOFTWARE',
      icon: <CircuitBoard className="w-12 h-12" />,
      skills: [
        'Cadence Virtuoso',
        'Xilinx Vivado',
        'Autodesk Fusion',
        'Rockwell Studio 5000',
        'ROS2 - Iron & Gazebo',
        'LTspice',
        'Keil µVision',
        'KiCad'
      ]
    },
    {
      title: 'CODE-BASE',
      icon: <Braces className="w-12 h-12" />,
      skills: [
        'SystemVerilog',
        'MATLAB',
        'Java',
        'Python',
        'C / C++',
        'Ladder Logic - PLC'
      ]
    },
    {
      title: 'SOFT SKILLS',
      icon: <Layers className="w-12 h-12" />,
      skills: [
        'Leadership',
        'Optimism',
        'Cross-functional Teamwork',
        'Reliable',
        'Attentive'
      ]
    }
  ];

  return (
    <section id="interests" className="py-24 md:py-32 bg-[#111111] border-t border-white/10 relative overflow-hidden">
      <CircuitBackground />
      <div className="max-w-7xl mx-auto px-6 md:px-12 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          className="mb-20 text-center relative z-20"
        >
          <span className="text-[10px] uppercase tracking-[0.5em] text-emerald-500/40 font-bold block mb-4">SECTION_04 // GUNS OF KNOWLEDGE</span>
          <h2 className="text-5xl md:text-7xl font-black text-white uppercase tracking-tighter">Technical Arsenal</h2>
          <HammerAnvil />
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {skillCategories.map((category, i) => (
            <motion.div
              key={category.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: false }}
              transition={{ delay: i * 0.1 }}
              whileHover={{ y: -6 }}
              // EASTER EGG: clicking the HARDWARE card launches the drone hunt (DroneHunt.tsx).
              // The only hint is the cursor ring growing over it, like it does on buttons.
              onClick={category.title === 'HARDWARE' ? (e) => startDroneHunt(e.clientX, e.clientY) : undefined}
              className={`group bg-black/90 border border-[#00d492]/30 p-8 flex flex-col items-center transition-colors hover:border-[#00d492] hover:shadow-[0_0_30px_rgba(0,212,146,0.15)] rounded-lg ${category.title === 'HARDWARE' ? 'cursor-pointer' : ''}`}
            >
              {/* Icon Circle */}
              <div className="w-24 h-24 rounded-full border border-[#00d492]/40 flex items-center justify-center mb-6 text-emerald-400 group-hover:border-[#00d492] group-hover:shadow-[0_0_20px_rgba(0,212,146,0.35)] transition-all">
                {category.icon}
              </div>

              {/* Title */}
              <h3 className="text-lg font-black text-white uppercase tracking-widest mb-6 text-center">
                {category.title}
              </h3>

              {/* Skills List */}
              <ul className="w-full flex flex-wrap gap-3 justify-center items-center">
                {category.skills.map((skill) => (
                  <li
                    key={skill}
                    className="border-[1px] border-[#00d492]/60 bg-[#00d492]/5 px-4 py-2 rounded-full text-white text-xs font-mono tracking-tighter hover:bg-[#00d492]/20 transition-colors"
                  >
                    {skill}
                  </li>
                ))}
              </ul>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// CERTIFICATIONS SECTION
// To add a certification: copy one object in `certs` and fill in:
//   title  → cert name
//   issuer → who issued it
//   date   → when you got it
//   color  → any CSS colour (hex is easiest) — used for the border, icon and hover glow
// The belt automatically duplicates the list so it loops seamlessly.
// ─────────────────────────────────────────────────────────────────────────────
const CERTS = [
  { title: 'GIS Mapathon Win', issuer: 'NeST Digital', date: 'Jun 2026', color: '#34d399' },
  { title: 'PCB Design Workshop', issuer: 'RSET / Electronauts', date: 'Sep 2024', color: '#22d3ee' },
  { title: 'Microprocessors and Microcontrollers', issuer: 'NPTEL', date: 'Jan–Apr 2025', color: '#fbbf24' },
  { title: 'Electronauts Execom', issuer: 'RSET / Electronauts', date: 'May 2026', color: '#c084fc' },
  { title: 'IEDC Summit 2024', issuer: 'IEDC', date: 'Sep 2024', color: '#60a5fa' },
  { title: 'CarbonX Hackathon Organizer', issuer: 'ECE Dept & C-DAC', date: 'Mar 2026', color: '#f472b6' },
  { title: 'Abhiyanthriki Organizer', issuer: 'RSET', date: 'Oct 2025', color: '#38bdf8' },
  { title: 'Multiple Intercollege Maths Quizzes', issuer: 'Various Colleges', date: '2023–2026', color: '#f87171' },
  { title: 'Machine Learning for Engineering and Science Applications', issuer: 'NPTEL', date: '2026', color: '#bef264' },
  { title: 'Bharatham — Art Festival', issuer: 'RSET', date: '2025–2026', color: '#e11d48' },
  { title: 'Embedded Sensing, Actuation and Interfacing Systems', issuer: 'NPTEL', date: '2026', color: '#fb923c' },
];

const CertificationsSection = () => {
  // Speed is in px/s — fast by default, slows down on hover.
  const FAST_SPEED = 110;  // default speed (no hover)
  const SLOW_SPEED = 30;   // speed when the mouse is over the belt (slow enough to read)
  const beltRef = useRef<HTMLDivElement>(null);
  const animRef = useRef<number>(0);
  const sectionRef = useRef<HTMLElement>(null);
  const beltVisible = useRef(true);
  const posRef = useRef(0);
  const speedRef = useRef(FAST_SPEED);
  const targetSpeedRef = useRef(FAST_SPEED);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { beltVisible.current = e.isIntersecting; });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Animate the belt using requestAnimationFrame for smooth, JS-driven scroll
  useEffect(() => {
    let last = performance.now();
    const CARD_W = 280 + 24; // card width + gap (px) — change if you resize cards
    const TOTAL_W = CARD_W * CERTS.length; // width of one full copy of the list
    const LERP = 0.04; // how quickly speed transitions (0–1, lower = smoother)

    const tick = (now: number) => {
      // clamp: after switching tabs, dt would otherwise be several seconds and the belt would jump
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      // Smoothly ease toward target speed
      speedRef.current += (targetSpeedRef.current - speedRef.current) * LERP;

      if (!beltVisible.current) { animRef.current = requestAnimationFrame(tick); return; }
      posRef.current -= speedRef.current * dt;
      // Reset when we've scrolled one full copy — creates seamless loop
      if (posRef.current <= -TOTAL_W) posRef.current += TOTAL_W;
      if (beltRef.current) {
        beltRef.current.style.transform = `translateX(${posRef.current}px)`;
      }
      animRef.current = requestAnimationFrame(tick);
    };
    animRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animRef.current);
  }, []);

  return (
    <section
      ref={sectionRef}
      id="certifications"
      className="py-24 md:py-32 bg-[#111111] border-t border-white/10 relative overflow-hidden"
    >
      <CircuitBackground />
      <div className="max-w-7xl mx-auto px-6 md:px-12 relative z-10 mb-16">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          className="text-center relative"
        >
          <span className="text-[10px] uppercase tracking-[0.5em] text-emerald-500/40 font-bold block mb-4">SECTION_05 // CREDENTIALS</span>
          <h2 className="text-5xl md:text-7xl font-black text-white uppercase tracking-tighter">Certifications</h2>

          {/* Floating Book (same bob as the phone in Contact) */}
          <motion.div
            className="hidden md:block absolute top-5 md:top-6 left-0 md:left-20 xl:left-36 pointer-events-none"
            animate={{ y: [-15, 10, -15] }}
            transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
          >
            <img
              src="/pictures/UI_Elements/book.png"
              alt=""
              draggable={false}
              className="w-20 md:w-28 pointer-events-none"
              style={{ imageRendering: 'pixelated', filter: 'drop-shadow(0 0 10px rgba(16,185,129,0.3))' }}
            />
          </motion.div>
        </motion.div>
      </div>

      {/* Conveyor belt — overflows the section so cards slide edge-to-edge */}
      <div
        className="relative overflow-hidden"
        onMouseEnter={() => { targetSpeedRef.current = SLOW_SPEED; }}
        onMouseLeave={() => { targetSpeedRef.current = FAST_SPEED; }}
      >
        {/* Left fade mask */}
        <div className="absolute left-0 top-0 bottom-0 w-24 bg-gradient-to-r from-[#111111] to-transparent z-10 pointer-events-none" />
        {/* Right fade mask */}
        <div className="absolute right-0 top-0 bottom-0 w-24 bg-gradient-to-l from-[#111111] to-transparent z-10 pointer-events-none" />

        {/* Belt — contains TWO copies of the list for seamless looping */}
        <div ref={beltRef} className="flex gap-6 py-3 will-change-transform" style={{ width: 'max-content' }}>
          {/* Render the list twice so the loop is seamless */}
          {[...CERTS, ...CERTS].map((cert, i) => (
            <div
              key={i}
              aria-hidden={i >= CERTS.length}
              // ── CERTIFICATE CARD ──────────────────────────────────────────
              // w-[280px] = card width. Change here AND update CARD_W in useEffect above.
              // colour comes from cert.color (see .cert-card in index.css).
              className="cert-card w-[280px] shrink-0 p-6 bg-black/70 border rounded-lg"
              style={{ ['--cert' as any]: cert.color }}
            >
              <div className="cert-icon w-10 h-10 rounded-lg border flex items-center justify-center mb-4">
                <Zap className="w-5 h-5" />
              </div>
              <h3 className="text-white font-bold text-sm uppercase tracking-tight mb-1 leading-snug">{cert.title}</h3>
              <p className="text-emerald-400/60 text-[11px] uppercase tracking-widest mb-3">{cert.issuer}</p>
              <span className="text-[10px] text-white/30 font-bold uppercase tracking-widest">{cert.date}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

const ContactSection = () => {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number>(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  // FIX: clipboard access can be refused (older browsers, some in-app browsers); fall back to opening the mail app.
  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(EMAIL);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.location.href = `mailto:${EMAIL}`;
    }
  };

  const card = "p-8 bg-black/70 border border-white/10 rounded-lg flex flex-col items-center text-center hover:border-emerald-500/60 hover:bg-black/80 hover:shadow-[0_0_30px_rgba(16,185,129,0.15)] transition-all group relative cursor-pointer";

  return (
    <section id="contact" className="py-24 md:py-32 bg-[#111111] border-t border-white/10 relative overflow-hidden">
      <CircuitBackground />
      <div className="max-w-7xl mx-auto px-6 md:px-12 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          className="mb-16 md:mb-20 text-center relative"
        >
          <span className="text-[10px] uppercase tracking-[0.5em] text-emerald-500/40 font-bold block mb-4">SECTION_06 // ESTABLISH_COMMS</span>
          <h2 className="text-5xl md:text-7xl font-black text-white uppercase tracking-tighter">Get In Touch</h2>
          <p className="mt-6 text-white/50 max-w-xl mx-auto">
            Open to internships and full-time roles in VLSI and embedded systems — or just a chat about a cool circuit.
          </p>

          {/* Floating Phone Animation */}
          <motion.div
            className="hidden md:block absolute -top-6 md:-top-10 right-4 md:right-32 xl:right-48 z-8"
            animate={{ y: [-15, 10, -15] }}
            transition={{
              duration: 3,
              repeat: Infinity,
              ease: "easeInOut"
            }}
          >
            <img
              src="/pictures/UI_Elements/phone.png"
              alt=""
              className="w-20 md:w-28 opacity-100 pointer-events-none"
              style={{
                filter: 'grayscale(90%) drop-shadow(0 0 10px rgba(16,185,129,0.3))',
                transform: 'scaleX(-1)'
              }}
            />
          </motion.div>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <motion.button
            onClick={copyEmail}
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className={card}
          >
            <Mail className="w-8 h-8 text-emerald-400 mb-4 group-hover:scale-110 transition-transform" />
            <span className="text-white text-sm font-medium">{copied ? 'Copied to clipboard!' : 'Email'}</span>
            <span className="mt-1 text-emerald-400/60 text-xs font-mono break-all">{EMAIL}</span>
            <div className="absolute bottom-3 text-[9px] uppercase tracking-widest text-white/20 font-bold opacity-0 group-hover:opacity-100 transition-opacity">Click to copy</div>
          </motion.button>

          <motion.a
            href={GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className={card}
          >
            <Github className="w-8 h-8 text-emerald-400 mb-4 group-hover:scale-110 transition-transform" />
            <span className="text-white text-sm font-medium">GitHub</span>
            <span className="mt-1 text-emerald-400/60 text-xs font-mono">@kaine-codes</span>
          </motion.a>

          <motion.a
            href={LINKEDIN_URL}
            target="_blank"
            rel="noopener noreferrer"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className={`${card} md:col-span-2 lg:col-span-1`}
          >
            <Linkedin className="w-8 h-8 text-emerald-400 mb-4 group-hover:scale-110 transition-transform" />
            <span className="text-white text-sm font-medium">LinkedIn</span>
            <span className="mt-1 text-emerald-400/60 text-xs font-mono">in/shine-daniel2</span>
          </motion.a>
        </div>
      </div>
    </section>
  );
};

// --- Header ---
const NAV_ITEMS = [
  { id: 'intro', label: 'About' },
  { id: 'experience', label: 'Experience' },
  { id: 'projects', label: 'Projects' },
  { id: 'interests', label: 'Skills' },
  { id: 'certifications', label: 'Certifications' },
];

// The header re-skins itself for the section you're in: Lego (light), Minecraft (dirt brown), modern (dark).
const HEADER_THEMES = {
  light: {
    bar: 'bg-white/85 border-slate-900',
    brand: 'text-slate-900',
    active: 'border-slate-900 text-slate-900 bg-white/60',
    idle: 'border-transparent text-slate-900 hover:text-white hover:bg-slate-900',
    icon: 'text-slate-900 border-slate-900',
    menu: 'bg-white border-slate-900',
    progress: 'from-[#ffeb3b] via-[#e53935] to-[#1e88e5]',
  },
  minecraft: {
    bar: 'bg-[#2a1c12]/90 border-[#140d08]',
    brand: 'text-stone-100',
    active: 'border-[#ef4444] text-white bg-[#ef4444]/15',
    idle: 'border-transparent text-stone-300 hover:text-white hover:bg-white/10',
    icon: 'text-stone-100 border-stone-100/40',
    menu: 'bg-[#2a1c12] border-[#140d08]',
    progress: 'from-[#7a0d0d] via-[#ff2a1a] to-[#ff8800]',
  },
  dark: {
    bar: 'bg-black/80 border-white/15',
    brand: 'text-white',
    active: 'border-emerald-400 text-emerald-300 bg-emerald-500/10',
    idle: 'border-transparent text-white/60 hover:text-white hover:bg-white/10',
    icon: 'text-white border-white/30',
    menu: 'bg-[#0d0d0d] border-white/15',
    progress: 'from-emerald-700 via-emerald-400 to-cyan-300',
  },
} as const;

const Header = ({ activeSection, onNavigate }: { activeSection: string; onNavigate: (id: string) => void }) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const t = HEADER_THEMES[activeSection === 'intro' ? 'light' : activeSection === 'experience' ? 'minecraft' : 'dark'];

  // Scroll progress bar along the bottom edge of the header
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 200, damping: 30, restDelta: 0.001 });

  const go = (id: string) => { setMenuOpen(false); onNavigate(id); };

  return (
    <>
      <header className={`fixed top-0 w-full z-[100] h-20 border-b-4 flex justify-between items-center px-6 md:px-12 shadow-md transition-colors duration-500 ${t.bar}`}>
        <button type="button" onClick={() => go('intro')} className="flex items-center gap-2 cursor-pointer" aria-label="Back to top">
          <div className="w-8 h-8 bg-[#e53935] border-2 border-slate-900 shadow-[2px_2px_0px_0px_#b71c1c]" />
          <span className={`text-xl font-black tracking-tighter uppercase transition-colors duration-500 ${t.brand}`}>SHINE//ECE</span>
        </button>

        <nav className="hidden lg:flex items-center gap-4 uppercase font-bold text-[10px] tracking-widest leading-none" aria-label="Sections">
          {NAV_ITEMS.map(({ id, label }) => (
            <button
              key={id}
              onClick={() => go(id)}
              aria-current={activeSection === id ? 'true' : undefined}
              className={`px-4 py-2 transition-all rounded cursor-pointer hover:scale-110 active:scale-95 uppercase border-2 ${activeSection === id ? t.active : t.idle}`}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <button
            onClick={() => go('contact')}
            className={`flex items-center font-black rounded border-2 uppercase text-[10px] transition-all cursor-pointer hover:scale-105 px-5 md:px-6 h-10 ${activeSection === 'contact'
              ? 'bg-[#e53935] text-white border-white shadow-[0px_0px_15px_rgba(255,255,255,0.3)]'
              : 'bg-[#e53935] text-white border-slate-900 shadow-[3px_3px_0px_0px_#b71c1c] active:translate-y-1 active:shadow-none'
              }`}
          >
            Connect
          </button>
          <button
            type="button"
            onClick={() => setMenuOpen(o => !o)}
            aria-expanded={menuOpen}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            className={`lg:hidden w-10 h-10 flex items-center justify-center rounded border-2 cursor-pointer transition-colors duration-500 ${t.icon}`}
          >
            {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        <motion.div aria-hidden className={`absolute left-0 right-0 -bottom-1 h-1 origin-left bg-gradient-to-r ${t.progress}`} style={{ scaleX: progress }} />
      </header>

      {/* Mobile / tablet menu (there was no navigation at all below 1024px before) */}
      <AnimatePresence>
        {menuOpen && (
          <motion.nav
            aria-label="Sections"
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.2 }}
            className={`lg:hidden fixed top-20 inset-x-0 z-[99] border-b-4 shadow-xl px-6 py-4 grid gap-2 ${t.menu}`}
          >
            {NAV_ITEMS.map(({ id, label }) => (
              <button
                key={id}
                onClick={() => go(id)}
                className={`text-left px-4 py-3 rounded border-2 uppercase font-bold text-xs tracking-widest cursor-pointer ${activeSection === id ? t.active : t.idle}`}
              >
                {label}
              </button>
            ))}
          </motion.nav>
        )}
      </AnimatePresence>
    </>
  );
};

// Little "back to top" button that appears once you're well down the page.
const BackToTop = ({ visible }: { visible: boolean }) => (
  <AnimatePresence>
    {visible && (
      <motion.button
        type="button"
        aria-label="Back to top"
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        initial={{ opacity: 0, scale: 0.6 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.6 }}
        whileHover={{ y: -3 }}
        className="fixed bottom-6 right-6 z-[90] w-12 h-12 flex items-center justify-center rounded-lg bg-black/80 border border-emerald-500/50 text-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.25)] hover:border-emerald-300 hover:text-emerald-200 cursor-pointer"
      >
        <ArrowUp className="w-5 h-5" />
      </motion.button>
    )}
  </AnimatePresence>
);

// --- Main App ---

const SECTION_IDS = ['intro', 'experience', 'projects', 'interests', 'certifications', 'contact'];

export default function App() {
  const [state, setState] = useState<AppState>(() => {
    try { return sessionStorage.getItem(INTRO_SEEN_KEY) ? 'portfolio' : 'loading'; } catch { return 'loading'; }
  });
  const [activeSection, setActiveSection] = useState('intro');
  const [showTop, setShowTop] = useState(false);

  const scrollToSection = useCallback((id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const toTerminal = useCallback(() => setState(s => (s === 'loading' ? 'terminal' : s)), []);
  const toPortfolio = useCallback(() => setState('portfolio'), []);

  // Any key or click skips the intro; once seen, it won't replay on reload in this tab.
  useEffect(() => {
    if (state === 'portfolio') {
      try { sessionStorage.setItem(INTRO_SEEN_KEY, '1'); } catch { /* ignore */ }
      return;
    }
    const skip = (e: Event) => {
      if (e instanceof KeyboardEvent && (e.key === 'Tab' || e.key === 'Shift')) return;
      setState('portfolio');
    };
    window.addEventListener('keydown', skip);
    window.addEventListener('pointerdown', skip);
    return () => {
      window.removeEventListener('keydown', skip);
      window.removeEventListener('pointerdown', skip);
    };
  }, [state]);

  useEffect(() => {
    if (state !== 'portfolio') return;

    let raf = 0;
    const handleScroll = () => {
      raf = 0;
      // Check if we're near the bottom of the page first (for Contact section)
      const scrollPosition = window.scrollY;
      const windowHeight = window.innerHeight;
      const fullHeight = document.documentElement.scrollHeight;
      setShowTop(scrollPosition > windowHeight * 1.5);

      if (scrollPosition + windowHeight >= fullHeight - 100) {
        setActiveSection('contact');
        unlockAdvancement({ id: 'contact', title: 'Signal Acquired', desc: 'Made it all the way to the end', icon: '/pictures/UI_Elements/comparator.png' });
        return;
      }

      // Otherwise, find the current section based on scroll position
      let current = 'intro';
      for (const id of SECTION_IDS) {
        const element = document.getElementById(id);
        if (element) {
          const rect = element.getBoundingClientRect();
          // We consider a section active if its top is within the upper part of the viewport
          if (rect.top <= 160) {
            current = id;
          }
        }
      }

      setActiveSection(current);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(handleScroll); };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    // Run once on mount to set initial state
    handleScroll();

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      cancelAnimationFrame(raf);
    };
  }, [state]);

  return (
    // reducedMotion="never": with "user", Windows' "Animation effects: Off" setting made Motion
    // skip every movement animation on the site (the old code didn't have this and animated fine).
    <MotionConfig reducedMotion="never">
      <div className="min-h-screen bg-slate-50 selection:bg-emerald-500 selection:text-black">
        <CustomCursor />
        <DroneHunt />
        {/* EASTER EGG: ↑↑↓↓←→←→BA */}
        <PartsBinOverflow />
        <AnimatePresence>
          {state === 'loading' && (
            <LoadingScreen key="loading" onComplete={toTerminal} />
          )}
          {state === 'terminal' && (
            <TerminalScreen key="terminal" onComplete={toPortfolio} />
          )}
        </AnimatePresence>

        {state === 'portfolio' && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: "easeOut" }}
          >
            <Header activeSection={activeSection} onNavigate={scrollToSection} />

            <main>
              <LegoSection />
              <TrailWrapper />
              <InterestsSection />
              <CertificationsSection />
              <ContactSection />
            </main>

            <footer className="bg-[#0a0a0a] py-20 text-slate-500 font-mono border-t border-white/5">
              <div className="max-w-7xl mx-auto px-6 md:px-12 text-center">
                <div className="mb-12">
                  <div className="text-5xl md:text-8xl font-black text-white/10 select-none leading-none">Let's Cook ;D</div>
                </div>
                {/* how many advancements you've unlocked (and a nudge that secrets exist) */}
                <AdvancementCounter />
                <div className="flex flex-col md:flex-row justify-between items-center gap-8 text-[10px] uppercase font-bold tracking-[0.4em]">
                  <div className="flex items-center gap-4">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span>© SHINE DANIEL // ECE // {new Date().getFullYear()}</span>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-4 sm:gap-8 items-center">
                    <span>MENTAL_STATE: OPERATIONAL</span>
                    <span>ENCRYPTION: GENZ-256</span>
                  </div>
                </div>
              </div>
            </footer>

            <BackToTop visible={showTop} />
            <AdvancementToasts />
          </motion.div>
        )}
      </div>
    </MotionConfig>
  );
}
