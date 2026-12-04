import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';

// ─────────────────────────────────────────────────────────────────────────────
// MINECRAFT-STYLE "ADVANCEMENT MADE!" TOASTS
// Call unlockAdvancement({...}) from anywhere. Each id fires at most once per page load,
// and toasts queue up so two never overlap. Mount <AdvancementToasts /> once (App does).
// Unlocks live in memory only, so a refresh resets every advancement (they used to be kept
// in sessionStorage, which made them survive refreshes).
// ─────────────────────────────────────────────────────────────────────────────

export type Advancement = { id: string; title: string; desc: string; icon?: string };

const EVENT = 'portfolio:advancement';
const fired = new Set<string>();

// one-time cleanup: drop the "adv:*" keys older versions saved, so nothing stale lingers
try {
  Object.keys(sessionStorage).filter(k => k.startsWith('adv:')).forEach(k => sessionStorage.removeItem(k));
} catch { /* storage blocked — nothing to clean */ }

export function unlockAdvancement(a: Advancement) {
  if (fired.has(a.id)) return;
  fired.add(a.id);
  window.dispatchEvent(new CustomEvent<Advancement>(EVENT, { detail: a }));
}

// ── EVERY ADVANCEMENT ON THE SITE ──
// Used by <AdvancementCounter /> in the footer. When you add a new unlockAdvancement(...) call
// somewhere, add a matching entry here too (same id) so the counter knows about it.
// secret: true → shown as a "?" slot with only the hint until it's unlocked.
export type CatalogEntry = Advancement & { secret?: boolean; hint?: string };
export const ALL_ADVANCEMENTS: CatalogEntry[] = [
  { id: 'circuit', title: 'Closed Loop', desc: 'Flipped the switch and lit up the name', icon: '/pictures/UI_Elements/torch.png', hint: 'Every circuit needs a switch' },
  { id: 'exp-trail', title: 'Redstone Runner', desc: 'Lit the whole experience trail', icon: '/pictures/UI_Elements/redstone.png', hint: 'Follow the red road to its end' },
  { id: 'first-open', title: 'Curious Engineer', desc: 'Opened a checkpoint for a closer look', icon: '/pictures/UI_Elements/book.png', hint: 'Take a closer look at something' },
  { id: 'fork', title: 'Fork in the Road', desc: 'Took a different project road', icon: '/pictures/UI_Elements/comparator.png', hint: 'Not every road is the same' },
  { id: 'contact', title: 'Signal Acquired', desc: 'Made it all the way to the end', icon: '/pictures/UI_Elements/comparator.png', hint: 'Reach the end of the page' },
  { id: 'drone-survived', title: 'Evasive Maneuvers', desc: 'Survived the drone hunt', icon: '/pictures/UI_Elements/torch.png', secret: true, hint: 'Some hardware bites back' },
  { id: 'drone-untouchable', title: 'Untouchable', desc: 'Dodged every single drone shot', icon: '/pictures/UI_Elements/Repeater.png', secret: true, hint: '…and some never get hit' },
  { id: 'drone-down', title: 'Anti-Air', desc: 'Shot down the rogue drone', icon: '/pictures/UI_Elements/redstone.png', secret: true, hint: 'The best defence is a good click' },
  { id: 'konami', title: 'Cheat Code Accepted', desc: '↑↑↓↓←→←→BA — +30 lives', icon: '/pictures/UI_Elements/piston.png', secret: true, hint: 'An old code still works here' },
];

const readUnlocked = () => new Set<string>(fired);

// Footer widget: "Advancements 3 / 9", an XP-style progress bar and one slot per advancement.
export function AdvancementCounter() {
  const [unlocked, setUnlocked] = useState(readUnlocked);
  const [fresh, setFresh] = useState<string | null>(null);

  useEffect(() => {
    const on = (e: Event) => {
      const id = (e as CustomEvent<Advancement>).detail.id;
      setUnlocked(prev => new Set(prev).add(id));
      setFresh(id);
    };
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);

  const total = ALL_ADVANCEMENTS.length;
  const got = ALL_ADVANCEMENTS.filter(a => unlocked.has(a.id)).length;
  const secretsLeft = ALL_ADVANCEMENTS.filter(a => a.secret && !unlocked.has(a.id)).length;

  // Kept deliberately quiet: no box, muted greys with a faint green accent, icons half-desaturated,
  // and the whole thing sits at ~60% opacity until you hover it.
  return (
    <div className="group/adv mx-auto mb-12 w-fit max-w-full font-minecraft opacity-60 hover:opacity-100 focus-within:opacity-100 transition-opacity duration-300">
      <div className="flex items-center justify-between gap-6 mb-1.5 text-[11px]">
        <span className="text-stone-400 tracking-wide">Advancements</span>
        <span className="text-stone-300">
          {got}<span className="text-stone-600"> / {total}</span>
        </span>
      </div>

      {/* thin progress line */}
      <div className="h-[3px] mb-2.5 bg-white/[0.06]" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={got} aria-label="Advancements unlocked">
        <div className="h-full bg-emerald-500/50 transition-[width] duration-700 ease-out" style={{ width: `${(got / total) * 100}%` }} />
      </div>

      <ul className="flex flex-wrap justify-center gap-1">
        {ALL_ADVANCEMENTS.map(a => {
          const on = unlocked.has(a.id);
          return (
            <li
              key={a.id}
              tabIndex={0}
              aria-label={on ? `${a.title}: ${a.desc}` : `Locked${a.secret ? ' secret' : ''} advancement. Hint: ${a.hint}`}
              className={`group relative w-8 h-8 flex items-center justify-center border outline-none focus-visible:border-stone-400 ${on
                ? 'bg-white/[0.05] border-white/15'
                : 'bg-transparent border-white/[0.07]'} ${fresh === a.id ? 'adv-slot-pop' : ''}`}
            >
              {on && a.icon
                ? <img src={a.icon} alt="" className="w-5 h-5 object-contain grayscale-[65%] opacity-80 group-hover:grayscale-0 group-hover:opacity-100 transition" style={{ imageRendering: 'pixelated' }} />
                : <span className="text-xs leading-none text-stone-600">{a.secret ? '?' : '·'}</span>}

              {/* tooltip */}
              <span className="pointer-events-none absolute bottom-full mb-2 left-1/2 -translate-x-1/2 w-max max-w-[220px] px-2.5 py-1.5 bg-[#161616] border border-white/10 text-left opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity z-30 normal-case tracking-normal">
                <span className={`block text-[11px] ${on ? 'text-emerald-300/80' : 'text-stone-400'}`}>{on ? a.title : a.secret ? '??? (secret)' : '???'}</span>
                <span className="block text-[10px] text-stone-500 whitespace-normal">{on ? a.desc : a.hint}</span>
              </span>
            </li>
          );
        })}
      </ul>

      <p className="mt-2 text-center text-[9px] text-stone-600 normal-case tracking-normal">
        {got === total
          ? 'All advancements unlocked. Respect.'
          : secretsLeft > 0
            ? `${secretsLeft} secret${secretsLeft === 1 ? '' : 's'} still hidden on this page…`
            : 'Hover a slot for a hint.'}
      </p>
    </div>
  );
}

const SHOW_MS = 4000;

export default function AdvancementToasts() {
  const [queue, setQueue] = useState<Advancement[]>([]);

  useEffect(() => {
    const on = (e: Event) => setQueue(q => [...q, (e as CustomEvent<Advancement>).detail]);
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);

  const current = queue[0];
  useEffect(() => {
    if (!current) return;
    const t = setTimeout(() => setQueue(q => q.slice(1)), SHOW_MS);
    return () => clearTimeout(t);
  }, [current]);

  return (
    // phones: bottom-centre (so it doesn't cover the card you're reading); md+: top-right under the header
    <div className="fixed z-[150] pointer-events-none bottom-24 left-1/2 -translate-x-1/2 md:bottom-auto md:left-auto md:translate-x-0 md:top-24 md:right-4" aria-live="polite">
      <AnimatePresence mode="wait">
        {current && (
          <motion.div
            key={current.id}
            initial={{ x: 360, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 360, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 26 }}
            className="w-[300px] flex items-center gap-3 p-2.5 pr-4 bg-[#212121] border-2 border-black shadow-[inset_2px_2px_0_#5a5a5a,inset_-2px_-2px_0_#0b0b0b,0_10px_30px_rgba(0,0,0,0.55)] font-minecraft"
          >
            <div className="shrink-0 w-12 h-12 bg-[#8b8b8b] border-2 border-t-[#373737] border-l-[#373737] border-b-white border-r-white flex items-center justify-center">
              {current.icon
                ? <img src={current.icon} alt="" className="w-8 h-8 object-contain" style={{ imageRendering: 'pixelated' }} />
                : <span className="text-[#ffff55] text-xl">★</span>}
            </div>
            <div className="min-w-0">
              <p className="text-[#ffff55] text-[13px] leading-tight">Advancement Made!</p>
              <p className="text-white text-[13px] leading-tight truncate">{current.title}</p>
              <p className="text-white/45 text-[11px] leading-snug mt-0.5">{current.desc}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
