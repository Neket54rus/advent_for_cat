import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import confetti from 'canvas-confetti';
import type { TeaserContent } from '../api';
import { hapticImpact, isInsideTelegram } from '../tg';

interface TeaserScreenProps {
  day: number;
  content: TeaserContent;
  justOpened: boolean;
  onBack: () => void;
}

const PLAYFUL_PHRASES = [
  'Терпение 😏',
  'Скоро узнаешь ✨',
  'Не подглядывать! 🤫',
  'Уже совсем близко 🎄',
  'Тсс… это сюрприз 🎁',
];

export function TeaserScreen({ day, content, justOpened, onBack }: TeaserScreenProps) {
  const [spins, setSpins] = useState(0);
  const [phraseIdx, setPhraseIdx] = useState<number | null>(null);

  useEffect(() => {
    if (!justOpened) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const colors = ['#F4A7B9', '#D4AF61', '#F2D58B', '#FBEDE6', '#1F5A3A'];
    const timers = [
      window.setTimeout(
        () => void confetti({ particleCount: 70, angle: 60, spread: 60, origin: { x: 0.1, y: 0.65 }, colors }),
        150,
      ),
      window.setTimeout(
        () => void confetti({ particleCount: 70, angle: 120, spread: 60, origin: { x: 0.9, y: 0.65 }, colors }),
        450,
      ),
      window.setTimeout(
        () => void confetti({ particleCount: 95, spread: 95, origin: { x: 0.5, y: 0.45 }, colors }),
        850,
      ),
    ];
    return () => timers.forEach(clearTimeout);
  }, [justOpened]);

  const handleCoinTap = () => {
    hapticImpact('medium');
    setSpins((s) => s + 1);
    setPhraseIdx((prev) => (prev === null ? 0 : (prev + 1) % PLAYFUL_PHRASES.length));
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 12 }}
      transition={{ duration: 0.25 }}
      style={{ display: 'flex', flexDirection: 'column', flex: 1 }}
    >
      <header className="screen-header">
        {!isInsideTelegram() && (
          <button type="button" className="screen-back" onClick={onBack}>
            ‹ Назад
          </button>
        )}
        <div className="screen-title">День {24 + day}</div>
      </header>

      <div className="teaser-stage">
        <div className="coin-wrapper">
          <motion.button
            type="button"
            className="coin-3d"
            aria-label="Нажать на золотую монету"
            onClick={handleCoinTap}
            animate={{
              rotateY: spins * 360 + 360,
              y: spins > 0 ? [0, -24, 0] : [0, -6, 0],
            }}
            transition={
              spins > 0
                ? {
                    rotateY: { duration: 0.85, ease: [0.22, 1, 0.36, 1] },
                    y: { duration: 0.5, ease: 'easeOut' },
                  }
                : {
                    rotateY: { repeat: Infinity, duration: 9, ease: 'linear' },
                    y: { repeat: Infinity, duration: 3.2, ease: 'easeInOut' },
                  }
            }
          >
            <span className="coin-face">
              <span className="coin-symbol">{content.title}</span>
            </span>
            <span className="coin-face coin-face--back">
              <span className="coin-symbol">✦</span>
            </span>
          </motion.button>
        </div>

        <div style={{ minHeight: 40, display: 'flex', alignItems: 'center' }}>
          <AnimatePresence mode="wait">
            {phraseIdx !== null ? (
              <motion.div
                key={phraseIdx}
                className="teaser-bubble"
                initial={{ opacity: 0, scale: 0.85, y: 6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9, y: -6 }}
                transition={{ duration: 0.2 }}
              >
                {PLAYFUL_PHRASES[phraseIdx]}
              </motion.div>
            ) : (
              <span className="cta-caption" style={{ margin: 0 }}>
                Нажми на монету ✨
              </span>
            )}
          </AnimatePresence>
        </div>

        <motion.p
          className="teaser-desc"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          {content.description}
        </motion.p>
      </div>
    </motion.section>
  );
}
