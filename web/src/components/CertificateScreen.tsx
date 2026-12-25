import { motion } from 'motion/react';
import { PARTNER_DATE, type ActivationInfo, type CertificateContent, type Role } from '../api';
import { formatDateRu } from '../dates';
import { hapticImpact, isInsideTelegram } from '../tg';
import { GiftCardFrame } from './GiftCardFrame';

interface CertificateScreenProps {
  day: number;
  content: CertificateContent;
  role: Role;
  activation?: ActivationInfo | null;
  onBack: () => void;
  onActivate: () => void;
}

export function CertificateScreen({
  day,
  content,
  role,
  activation,
  onBack,
  onActivate,
}: CertificateScreenProps) {
  const isOwner = role === 'owner';
  const isUsed = Boolean(isOwner && activation?.used);
  const scheduledFor = isOwner ? activation?.scheduledFor ?? null : null;
  const isPartnerChoice = scheduledFor === PARTNER_DATE;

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

      <motion.div
        className="stamp-wrap"
        initial={{ opacity: 0, scale: 0.78, rotate: -4 }}
        animate={{ opacity: 1, scale: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 230, damping: 20 }}
      >
        <GiftCardFrame day={day}>
          <div>
            <motion.div
              className="cert-badge"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.14 }}
            >
              {content.badge}
            </motion.div>

            <motion.h2
              className="cert-title"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.22 }}
            >
              {content.title}
            </motion.h2>

            <motion.p
              className="cert-desc"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
            >
              {content.description}
            </motion.p>
          </div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.38 }}
          >
            <div className="cert-divider">
              <span className="cert-divider-line" />
              <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
                <path
                  d="M8 0 L9.8 6.2 L16 8 L9.8 9.8 L8 16 L6.2 9.8 L0 8 L6.2 6.2 Z"
                  fill="currentColor"
                />
              </svg>
              <span className="cert-divider-line" />
            </div>
            <div className="cert-footer">{content.footer}</div>
          </motion.div>
        </GiftCardFrame>

        {isUsed && (
          <motion.div
            className="used-stamp"
            initial={{ opacity: 0, scale: 2.1, rotate: -22 }}
            animate={{ opacity: 1, scale: 1, rotate: -12 }}
            transition={{ type: 'spring', stiffness: 320, damping: 18, delay: 0.25 }}
          >
            <div className="used-stamp-inner">ИСПОЛЬЗОВАН</div>
          </motion.div>
        )}
      </motion.div>

      {isOwner && !isUsed && (
        <motion.div
          style={{ display: 'flex', flexDirection: 'column', marginTop: 'auto' }}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.34 }}
        >
          {scheduledFor && (
            <div className="scheduled-badge">
              <span>{isPartnerChoice ? '✨' : '📅'}</span>
              <span>
                {isPartnerChoice
                  ? 'Дату назначит он'
                  : `Запланировано на ${formatDateRu(scheduledFor)}`}
              </span>
            </div>
          )}

          <button
            type="button"
            className="primary-btn"
            onClick={() => {
              hapticImpact('light');
              onActivate();
            }}
          >
            {isPartnerChoice
              ? 'Выбрать дату самой'
              : scheduledFor
                ? 'Изменить дату'
                : 'Активировать сертификат'}
          </button>

          {!scheduledFor && (
            <p className="cta-caption">
              Откроется выбор даты — её можно будет изменить в любой момент
            </p>
          )}
        </motion.div>
      )}
    </motion.section>
  );
}
