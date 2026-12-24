import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import confetti from 'canvas-confetti';
import type { DayItem, Role } from '../api';
import { hapticImpact, hapticNotification } from '../tg';
import { Countdown } from './Countdown';
import { DoorCard } from './DoorCard';

interface CalendarScreenProps {
  days: DayItem[];
  role: Role;
  serverOffsetMs: number;
  onRefreshState: () => void;
  onOpenReadyDay: (day: number) => Promise<boolean>;
  onSelectOpenedDay: (day: number) => void;
}

const TITLE_LETTERS = 'АДВЕНТ'.split('');
const PALETTE = ['#F4A7B9', '#D4AF61', '#FBEDE6', '#1F5A3A', '#CF3D5C'];

function formatRemainingRu(ms: number): string {
  if (ms <= 60_000) return 'меньше минуты';
  const totalMin = Math.ceil(ms / 60_000);
  const days = Math.floor(totalMin / (60 * 24));
  const hours = Math.floor((totalMin % (60 * 24)) / 60);
  const mins = totalMin % 60;
  if (days > 0) {
    return `${days} д ${hours} ч`;
  }
  if (hours > 0) {
    return `${hours} ч ${mins} мин`;
  }
  return `${mins} мин`;
}

export function CalendarScreen({
  days,
  role,
  serverOffsetMs,
  onRefreshState,
  onOpenReadyDay,
  onSelectOpenedDay,
}: CalendarScreenProps) {
  const [wobbleDay, setWobbleDay] = useState<number | null>(null);
  const [openingDay, setOpeningDay] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const wobbleTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (wobbleTimerRef.current) clearTimeout(wobbleTimerRef.current);
    };
  }, []);

  const showToast = useCallback((text: string) => {
    setToast(text);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const handleTap = useCallback(
    async (item: DayItem) => {
      if (openingDay !== null) return;

      if (item.state === 'locked') {
        hapticNotification('error');
        setWobbleDay(item.day);
        if (wobbleTimerRef.current) clearTimeout(wobbleTimerRef.current);
        wobbleTimerRef.current = window.setTimeout(() => setWobbleDay(null), 480);

        const nowMs = Date.now() + serverOffsetMs;
        const diffMs = Date.parse(item.unlockAt) - nowMs;
        if (diffMs > 0) {
          showToast(`Откроется через ${formatRemainingRu(diffMs)} ⏳`);
        } else {
          showToast('Дверца скоро откроется ✨');
        }
        return;
      }

      if (item.state === 'opened') {
        hapticImpact('light');
        onSelectOpenedDay(item.day);
        return;
      }

      // Ready door (owner only)
      setOpeningDay(item.day);
      hapticImpact('heavy');

      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!reducedMotion) {
        void confetti({
          particleCount: item.day === 7 ? 110 : 65,
          spread: item.day === 7 ? 100 : 72,
          origin: { y: 0.52 },
          colors: PALETTE,
        });
      }

      const [ok] = await Promise.all([
        onOpenReadyDay(item.day),
        new Promise((r) => setTimeout(r, reducedMotion ? 180 : 580)),
      ]);

      setOpeningDay(null);
      if (!ok) {
        showToast('Не удалось открыть дверцу — попробуй ещё раз');
      }
    },
    [openingDay, serverOffsetMs, showToast, onSelectOpenedDay, onOpenReadyDay],
  );

  return (
    <motion.main
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      style={{ display: 'flex', flexDirection: 'column', flex: 1 }}
    >
      {role !== 'owner' && (
        <div className="guest-banner">
          Это календарь для моей кошечки — ты смотришь в режиме гостя 👀
        </div>
      )}

      <h1 className="advent-title" aria-label="АДВЕНТ">
        {TITLE_LETTERS.map((ch, idx) => (
          <motion.span
            key={idx}
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              type: 'spring',
              stiffness: 320,
              damping: 22,
              delay: idx * 0.045,
            }}
          >
            {ch}
          </motion.span>
        ))}
      </h1>

      <motion.p
        className="advent-subtitle"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.24 }}
      >
        для моей кошечки 🐾
      </motion.p>

      <Countdown
        days={days}
        serverOffsetMs={serverOffsetMs}
        onReachZero={onRefreshState}
      />

      <section className="doors-grid" aria-label="Дверцы календаря">
        {days.map((item, idx) => (
          <DoorCard
            key={item.day}
            item={item}
            index={idx}
            isWobbling={wobbleDay === item.day}
            isOpening={openingDay === item.day}
            onTap={handleTap}
          />
        ))}
      </section>

      <AnimatePresence>
        {toast && (
          <motion.div
            className="toast"
            role="status"
            initial={{ opacity: 0, y: 16, x: '-50%' }}
            animate={{ opacity: 1, y: 0, x: '-50%' }}
            exit={{ opacity: 0, y: 12, x: '-50%' }}
            transition={{ duration: 0.2 }}
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.main>
  );
}
