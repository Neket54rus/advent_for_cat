import { motion } from 'motion/react';
import { isInsideTelegram } from '../tg';
import { GiftCardFrame } from './GiftCardFrame';

interface HiddenGuestScreenProps {
  day: number;
  onBack: () => void;
}

export function HiddenGuestScreen({ day, onBack }: HiddenGuestScreenProps) {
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

      <div className="stamp-wrap">
        <GiftCardFrame day={day}>
          <div style={{ margin: 'auto 0', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontSize: 42 }} aria-hidden="true">
              🔒
            </div>
            <h2 className="cert-title" style={{ margin: 0, fontSize: 20 }}>
              Это только для моей кошечки 💌
            </h2>
            <p className="cert-desc">Этот подарок остался личным секретом.</p>
          </div>
        </GiftCardFrame>
      </div>
    </motion.section>
  );
}
