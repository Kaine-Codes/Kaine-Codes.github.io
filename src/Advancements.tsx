import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';

// ─────────────────────────────────────────────────────────────────────────────
// MINECRAFT-STYLE "ADVANCEMENT MADE!" TOASTS
// Call unlockAdvancement({...}) from anywhere. Each id fires at most once per browser
// session, and toasts queue up so two never overlap. Mount <AdvancementToasts /> once (App does).
// ─────────────────────────────────────────────────────────────────────────────

export type Advancement = { id: string; title: string; desc: string; icon?: string };

const EVENT = 'portfolio:advancement';
const fired = new Set<string>();

export function unlockAdvancement(a: Advancement) {
  if (fired.has(a.id)) return;
  fired.add(a.id);
  try {
    const key = `adv:${a.id}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
  } catch { /* storage blocked (private mode etc.) — still show it once */ }
  window.dispatchEvent(new CustomEvent<Advancement>(EVENT, { detail: a }));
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
