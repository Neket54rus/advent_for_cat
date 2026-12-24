import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { LetterContent } from '../api';
import { hapticImpact, isInsideTelegram } from '../tg';

interface LetterScreenProps {
  day: number;
  content: LetterContent;
  onBack: () => void;
}

export function LetterScreen({ day, content, onBack }: LetterScreenProps) {
  const [phase, setPhase] = useState<'sealed' | 'opening' | 'open'>('sealed');
  const paragraphs = content.body
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const handleBreakSeal = () => {
    if (phase !== 'sealed') return;
    hapticImpact('medium');
    setPhase('opening');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.setTimeout(() => setPhase('open'), reduced ? 150 : 780);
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

      <AnimatePresence mode="wait">
        {phase !== 'open' ? (
          <motion.div
            key="envelope"
            className="envelope-stage"
            exit={{ opacity: 0, scale: 0.94, y: -16 }}
            transition={{ duration: 0.35 }}
          >
            <div
              className="envelope-box"
              role="button"
              tabIndex={0}
              aria-label="Открыть конверт с письмом"
              onClick={handleBreakSeal}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleBreakSeal();
                }
              }}
            >
              {/* Back of envelope (checkerboard frame + dark interior) */}
              <div className="envelope-body envelope-body--d6" style={{ zIndex: 1 }}>
                <div
                  style={{
                    width: '100%',
                    height: '100%',
                    background: '#6E1433',
                  }}
                />
              </div>

              {/* Letter sliding out from inside the envelope pocket */}
              <motion.div
                style={{
                  position: 'absolute',
                  left: '9%',
                  right: '9%',
                  top: '18%',
                  bottom: '12%',
                  borderRadius: 8,
                  background: '#FBEDE6',
                  border: '1.5px solid #D4AF61',
                  boxShadow: '0 8px 20px rgba(0, 0, 0, 0.28)',
                  zIndex: 2,
                }}
                animate={phase === 'opening' ? { y: -88 } : { y: 0 }}
                transition={{ duration: 0.55, delay: 0.22, ease: [0.22, 1, 0.36, 1] }}
              />

              {/* Front pocket of envelope (covers lower part of the letter) */}
              <div
                style={{
                  position: 'absolute',
                  inset: 10,
                  zIndex: 3,
                  pointerEvents: 'none',
                  overflow: 'hidden',
                  borderRadius: 4,
                }}
              >
                <svg
                  viewBox="0 0 330 240"
                  preserveAspectRatio="none"
                  style={{ width: '100%', height: '100%', display: 'block' }}
                  aria-hidden="true"
                >
                  <path d="M0 0 L165 130 L330 0 L330 240 L0 240 Z" fill="#A5234E" />
                  <path
                    d="M0 240 L165 126 L330 240"
                    fill="#8E1C43"
                    stroke="rgba(226,189,107,0.65)"
                    strokeWidth="1.5"
                  />
                </svg>
              </div>

              {/* Top triangular flap rotating in 3D behind the rising letter */}
              <motion.div
                className="envelope-flap"
                initial={{ rotateX: 0, zIndex: 4 }}
                animate={
                  phase === 'opening'
                    ? { rotateX: -175, zIndex: 1 }
                    : { rotateX: 0, zIndex: 4 }
                }
                transition={{
                  rotateX: { duration: 0.5, ease: [0.22, 1, 0.36, 1] },
                  zIndex: { delay: 0.2, duration: 0 },
                }}
              >
                <svg
                  viewBox="0 0 330 140"
                  preserveAspectRatio="none"
                  style={{ width: '100%', height: '100%', display: 'block' }}
                  aria-hidden="true"
                >
                  <path
                    d="M10 10 L320 10 L165 132 Z"
                    fill="#B32856"
                    stroke="#E2BD6B"
                    strokeWidth="2"
                  />
                </svg>
              </motion.div>

              {/* Wax heart seal */}
              <motion.div
                className="wax-seal"
                animate={
                  phase === 'opening'
                    ? { scale: [1, 1.25, 0], rotate: [0, -14, 24], opacity: [1, 1, 0] }
                    : { scale: [1, 1.05, 1] }
                }
                transition={
                  phase === 'opening'
                    ? { duration: 0.32 }
                    : { repeat: Infinity, duration: 2.4, ease: 'easeInOut' }
                }
              >
                <span aria-hidden="true">❤️</span>
              </motion.div>
            </div>

            <p className="cta-caption" style={{ marginTop: 22, fontSize: 13 }}>
              Нажми на сургучную печать, чтобы открыть письмо
            </p>
          </motion.div>
        ) : (
          <motion.article
            key="letter"
            className="letter-paper"
            initial={{ opacity: 0, y: 40, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 200, damping: 22 }}
          >
            <h2 className="letter-title">{content.title}</h2>
            {paragraphs.map((p, idx) => (
              <motion.p
                key={idx}
                className="letter-paragraph"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.14 + idx * 0.12, duration: 0.4 }}
              >
                {p}
              </motion.p>
            ))}
            <motion.div
              className="letter-signature"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.25 + paragraphs.length * 0.12 }}
            >
              С любовью ❤️
            </motion.div>
          </motion.article>
        )}
      </AnimatePresence>
    </motion.section>
  );
}
