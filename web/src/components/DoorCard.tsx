import { motion } from 'motion/react';
import type { DayItem } from '../api';

interface DoorCardProps {
  item: DayItem;
  index: number;
  isWobbling: boolean;
  isOpening: boolean;
  onTap: (item: DayItem) => void;
}

const TILTS = [-2.5, 2.2, -3, 2.8, -3.5, 3.4, 0];

function LockIcon({ x, y, color }: { x: number; y: number; color: string }) {
  return (
    <g transform={`translate(${x}, ${y})`} fill={color} opacity="0.9">
      <path
        d="M5 7V5.2a3.5 3.5 0 0 1 7 0V7h1.2A1.8 1.8 0 0 1 15 8.8v5.4A1.8 1.8 0 0 1 13.2 16H3.8A1.8 1.8 0 0 1 2 14.2V8.8A1.8 1.8 0 0 1 3.8 7H5Zm1.7 0h3.6V5.2a1.8 1.8 0 1 0-3.6 0V7Zm1.8 3.2a1.1 1.1 0 0 0-.6 2v1.2h1.2v-1.2a1.1 1.1 0 0 0-.6-2Z"
        fillRule="evenodd"
      />
    </g>
  );
}

function ReadyRibbon({ x, y, gradId }: { x: number; y: number; gradId: string }) {
  return (
    <g transform={`translate(${x}, ${y})`}>
      <path
        d="M-6 2 L82 0 C88 0 92 4 90 10 L86 24 C85 27 82 28 78 28 L-6 30 L4 16 Z"
        fill={`url(#${gradId})`}
        stroke="#C59D4B"
        strokeWidth="1"
      />
      <text
        x="46"
        y="19"
        textAnchor="middle"
        fill="#3A0D1F"
        fontFamily="Manrope, sans-serif"
        fontWeight="800"
        fontSize="11"
        letterSpacing="0.06em"
      >
        ОТКРЫТЬ
      </text>
    </g>
  );
}

function renderDoorArt(day: number, state: DayItem['state']) {
  const num = 24 + day;
  const locked = state === 'locked';
  const ready = state === 'ready';
  const ribbonId = `ribbonGrad-${day}`;

  switch (day) {
    case 1: {
      // 25: Pink square with crimson/cream triangular sawtooth border
      const teethTop = Array.from({ length: 10 }, (_, i) => {
        const x = 10 + i * 16;
        return `M${x},6 L${x + 8},16 L${x + 16},6 Z`;
      }).join(' ');
      const teethBot = Array.from({ length: 10 }, (_, i) => {
        const x = 10 + i * 16;
        return `M${x},174 L${x + 8},164 L${x + 16},174 Z`;
      }).join(' ');
      const teethLeft = Array.from({ length: 10 }, (_, i) => {
        const y = 10 + i * 16;
        return `M6,${y} L16,${y + 8} L6,${y + 16} Z`;
      }).join(' ');
      const teethRight = Array.from({ length: 10 }, (_, i) => {
        const y = 10 + i * 16;
        return `M174,${y} L164,${y + 8} L174,${y + 16} Z`;
      }).join(' ');

      return (
        <svg viewBox="0 0 180 180" className="door-svg" aria-hidden="true">
          <defs>
            <linearGradient id={ribbonId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFF4EE" />
              <stop offset="100%" stopColor="#F5C9D4" />
            </linearGradient>
            <linearGradient id="d25Bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FAABC0" />
              <stop offset="100%" stopColor="#EE7A99" />
            </linearGradient>
          </defs>
          <rect x="6" y="6" width="168" height="168" rx="4" fill="#FBEDE6" />
          <path d={`${teethTop} ${teethBot} ${teethLeft} ${teethRight}`} fill="#C41E44" />
          <rect x="16" y="16" width="148" height="148" rx="2" fill="url(#d25Bg)" />
          {locked && <LockIcon x={81} y={24} color="#8E1233" />}
          <text
            x="90"
            y="112"
            textAnchor="middle"
            fill="#9E1136"
            fontFamily="Unbounded, sans-serif"
            fontWeight="800"
            fontSize="60"
            style={{ filter: 'drop-shadow(0 3px 0 rgba(58,13,31,0.35))' }}
          >
            {num}
          </text>
          {ready && <ReadyRibbon x={86} y={22} gradId={ribbonId} />}
        </svg>
      );
    }

    case 2: {
      // 26: Golden circle with scalloped green-and-gold striped outer rosette
      const petals = Array.from({ length: 24 }, (_, i) => {
        const angle = (i * 360) / 24;
        return (
          <g key={i} transform={`rotate(${angle} 90 90)`}>
            <ellipse
              cx="90"
              cy="14"
              rx="10"
              ry="13"
              fill={i % 2 === 0 ? '#1F5A3A' : '#D4AF61'}
            />
          </g>
        );
      });
      return (
        <svg viewBox="0 0 180 180" className="door-svg" aria-hidden="true">
          <defs>
            <linearGradient id={ribbonId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFF4EE" />
              <stop offset="100%" stopColor="#F5C9D4" />
            </linearGradient>
            <radialGradient id="d26Gold" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#EAD084" />
              <stop offset="100%" stopColor="#C19A45" />
            </radialGradient>
          </defs>
          {petals}
          <circle cx="90" cy="90" r="69" fill="#18492E" />
          <circle cx="90" cy="90" r="64" fill="url(#d26Gold)" />
          {locked && <LockIcon x={81} y={36} color="#1F5A3A" />}
          <text
            x="90"
            y="112"
            textAnchor="middle"
            fill="#144D30"
            fontFamily="Unbounded, sans-serif"
            fontWeight="800"
            fontSize="52"
          >
            {num}
          </text>
          {ready && <ReadyRibbon x={86} y={22} gradId={ribbonId} />}
        </svg>
      );
    }

    case 3: {
      // 27: Tall vertical wine rectangle with pink/maroon checkered border
      const checks: React.ReactElement[] = [];
      const size = 10;
      for (let x = 14; x < 154; x += size) {
        const idx = (x - 14) / size;
        checks.push(
          <rect key={`t-${x}`} x={x} y={6} width={size} height={size} fill={idx % 2 === 0 ? '#F4A7B9' : '#4E1128'} />,
          <rect key={`t2-${x}`} x={x} y={16} width={size} height={size} fill={idx % 2 === 1 ? '#F4A7B9' : '#4E1128'} />,
          <rect key={`b-${x}`} x={x} y={184} width={size} height={size} fill={idx % 2 === 0 ? '#F4A7B9' : '#4E1128'} />,
          <rect key={`b2-${x}`} x={x} y={194} width={size} height={size} fill={idx % 2 === 1 ? '#F4A7B9' : '#4E1128'} />,
        );
      }
      for (let y = 26; y < 184; y += size) {
        const idx = (y - 26) / size;
        checks.push(
          <rect key={`l-${y}`} x={14} y={y} width={size} height={size} fill={idx % 2 === 0 ? '#F4A7B9' : '#4E1128'} />,
          <rect key={`l2-${y}`} x={24} y={y} width={size} height={size} fill={idx % 2 === 1 ? '#F4A7B9' : '#4E1128'} />,
          <rect key={`r-${y}`} x={134} y={y} width={size} height={size} fill={idx % 2 === 0 ? '#F4A7B9' : '#4E1128'} />,
          <rect key={`r2-${y}`} x={144} y={y} width={size} height={size} fill={idx % 2 === 1 ? '#F4A7B9' : '#4E1128'} />,
        );
      }
      return (
        <svg viewBox="0 0 168 210" className="door-svg" aria-hidden="true">
          <defs>
            <linearGradient id={ribbonId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFF4EE" />
              <stop offset="100%" stopColor="#F5C9D4" />
            </linearGradient>
          </defs>
          <rect x="14" y="6" width="140" height="198" fill="#460F24" />
          {checks}
          <rect x="34" y="26" width="100" height="158" fill="#4B1027" />
          {locked && <LockIcon x={75} y={40} color="#F4A7B9" />}
          <text
            x="84"
            y="122"
            textAnchor="middle"
            fill="#F4A7B9"
            fontFamily="Unbounded, sans-serif"
            fontWeight="800"
            fontSize="44"
          >
            {num}
          </text>
          {ready && <ReadyRibbon x={74} y={24} gradId={ribbonId} />}
        </svg>
      );
    }

    case 4: {
      // 28: Cream postage stamp with scalloped perforations & double border
      const holes: React.ReactElement[] = [];
      for (let x = 14; x <= 176; x += 18) {
        holes.push(<circle key={`th-${x}`} cx={x} cy={6} r={5.5} fill="#3A0D1F" />);
        holes.push(<circle key={`bh-${x}`} cx={x} cy={144} r={5.5} fill="#3A0D1F" />);
      }
      for (let y = 20; y <= 130; y += 18) {
        holes.push(<circle key={`lh-${y}`} cx={6} cy={y} r={5.5} fill="#3A0D1F" />);
        holes.push(<circle key={`rh-${y}`} cx={184} cy={y} r={5.5} fill="#3A0D1F" />);
      }
      return (
        <svg viewBox="0 0 190 150" className="door-svg" aria-hidden="true">
          <defs>
            <linearGradient id={ribbonId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFF4EE" />
              <stop offset="100%" stopColor="#F5C9D4" />
            </linearGradient>
          </defs>
          <rect x="6" y="6" width="178" height="138" rx="4" fill="#FBEDE6" />
          {holes}
          <rect x="18" y="18" width="154" height="114" fill="none" stroke="#8C1D40" strokeWidth="2.2" />
          <rect x="23" y="23" width="144" height="104" fill="#F9DFDF" stroke="#D4AF61" strokeWidth="1.2" />
          {locked && <LockIcon x={144} y={28} color="#C69A47" />}
          <text
            x="95"
            y="95"
            textAnchor="middle"
            fill="#4E1027"
            fontFamily="Unbounded, sans-serif"
            fontWeight="800"
            fontSize="50"
          >
            {num}
          </text>
          {ready && <ReadyRibbon x={92} y={18} gradId={ribbonId} />}
        </svg>
      );
    }

    case 5: {
      // 29: Deep green horizontal ticket with gold frame & side cutouts
      return (
        <svg viewBox="0 0 196 124" className="door-svg" aria-hidden="true">
          <defs>
            <linearGradient id={ribbonId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFF4EE" />
              <stop offset="100%" stopColor="#F5C9D4" />
            </linearGradient>
            <linearGradient id="d29Gold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#EBD083" />
              <stop offset="50%" stopColor="#C39842" />
              <stop offset="100%" stopColor="#E6C775" />
            </linearGradient>
          </defs>
          <path
            d="M8,8 H188 V46 A16,16 0 0 0 188,78 V116 H8 V78 A16,16 0 0 0 8,46 Z"
            fill="url(#d29Gold)"
          />
          <path
            d="M17,17 H179 V43 A19,19 0 0 0 179,81 V107 H17 V81 A19,19 0 0 0 17,43 Z"
            fill="#1F5A3A"
          />
          {locked && <LockIcon x={146} y={23} color="#D4AF61" />}
          <text
            x="98"
            y="80"
            textAnchor="middle"
            fill="#F8D7DE"
            fontFamily="Unbounded, sans-serif"
            fontWeight="800"
            fontSize="48"
          >
            {num}
          </text>
          {ready && <ReadyRibbon x={96} y={14} gradId={ribbonId} />}
        </svg>
      );
    }

    case 6: {
      // 30: Berry-rose square with gold/crimson checkered border
      const checks: React.ReactElement[] = [];
      const s = 10;
      for (let x = 10; x < 170; x += s) {
        const idx = (x - 10) / s;
        checks.push(
          <rect key={`t-${x}`} x={x} y={10} width={s} height={s} fill={idx % 2 === 0 ? '#E2BD6B' : '#962348'} />,
          <rect key={`t2-${x}`} x={x} y={20} width={s} height={s} fill={idx % 2 === 1 ? '#E2BD6B' : '#962348'} />,
          <rect key={`b-${x}`} x={x} y={150} width={s} height={s} fill={idx % 2 === 0 ? '#E2BD6B' : '#962348'} />,
          <rect key={`b2-${x}`} x={x} y={160} width={s} height={s} fill={idx % 2 === 1 ? '#E2BD6B' : '#962348'} />,
        );
      }
      for (let y = 30; y < 150; y += s) {
        const idx = (y - 30) / s;
        checks.push(
          <rect key={`l-${y}`} x={10} y={y} width={s} height={s} fill={idx % 2 === 0 ? '#E2BD6B' : '#962348'} />,
          <rect key={`l2-${y}`} x={20} y={y} width={s} height={s} fill={idx % 2 === 1 ? '#E2BD6B' : '#962348'} />,
          <rect key={`r-${y}`} x={150} y={y} width={s} height={s} fill={idx % 2 === 0 ? '#E2BD6B' : '#962348'} />,
          <rect key={`r2-${y}`} x={160} y={y} width={s} height={s} fill={idx % 2 === 1 ? '#E2BD6B' : '#962348'} />,
        );
      }
      return (
        <svg viewBox="0 0 180 180" className="door-svg" aria-hidden="true">
          <defs>
            <linearGradient id={ribbonId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFF4EE" />
              <stop offset="100%" stopColor="#F5C9D4" />
            </linearGradient>
          </defs>
          <rect x="10" y="10" width="160" height="160" fill="#9D234B" />
          {checks}
          <rect x="30" y="30" width="120" height="120" fill="#A5234E" />
          {locked && <LockIcon x={81} y={38} color="#F4A7B9" />}
          <text
            x="90"
            y="112"
            textAnchor="middle"
            fill="#F6A5BC"
            fontFamily="Unbounded, sans-serif"
            fontWeight="800"
            fontSize="44"
          >
            {num}
          </text>
          {ready && <ReadyRibbon x={84} y={20} gradId={ribbonId} />}
        </svg>
      );
    }

    default: {
      // 31: Grand ornate wide golden ticket with wine interior & `?` coin
      const scallops: React.ReactElement[] = [];
      for (let x = 22; x <= 258; x += 14) {
        scallops.push(<circle key={`ts-${x}`} cx={x} cy={8} r={4.5} fill="#3A0D1F" />);
        scallops.push(<circle key={`bs-${x}`} cx={x} cy={142} r={4.5} fill="#3A0D1F" />);
      }
      for (let y = 22; y <= 128; y += 14) {
        scallops.push(<circle key={`ls-${y}`} cx={8} cy={y} r={4.5} fill="#3A0D1F" />);
        scallops.push(<circle key={`rs-${y}`} cx={272} cy={y} r={4.5} fill="#3A0D1F" />);
      }
      return (
        <svg viewBox="0 0 280 154" className="door-svg" aria-hidden="true">
          <defs>
            <linearGradient id={ribbonId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFF4EE" />
              <stop offset="100%" stopColor="#F5C9D4" />
            </linearGradient>
            <linearGradient id="d31Gold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#F3DA8D" />
              <stop offset="48%" stopColor="#C89B45" />
              <stop offset="100%" stopColor="#F0D281" />
            </linearGradient>
            <radialGradient id="coinGold" cx="32%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#FFF2BF" />
              <stop offset="50%" stopColor="#DFB459" />
              <stop offset="100%" stopColor="#9B7124" />
            </radialGradient>
          </defs>
          <rect x="8" y="8" width="264" height="134" rx="10" fill="url(#d31Gold)" />
          {scallops}
          <rect x="20" y="20" width="240" height="110" rx="8" fill="#460F24" stroke="#F2D58B" strokeWidth="1.5" />
          <rect x="26" y="26" width="228" height="98" rx="5" fill="none" stroke="rgba(242,213,139,0.45)" strokeWidth="1" />
          {/* Four-point decorative stars */}
          <path d="M58 70 L61 77 L68 80 L61 83 L58 90 L55 83 L48 80 L55 77 Z" fill="#F2D58B" opacity="0.85" />
          <path d="M214 48 L216 54 L222 56 L216 58 L214 64 L212 58 L206 56 L212 54 Z" fill="#F2D58B" opacity="0.9" />
          <text
            x="132"
            y="96"
            textAnchor="middle"
            fill="url(#d31Gold)"
            fontFamily="Unbounded, sans-serif"
            fontWeight="800"
            fontSize="62"
          >
            {num}
          </text>
          {/* Overlapping golden `?` coin */}
          <g transform="translate(230, 114)">
            <circle r="27" fill="url(#coinGold)" stroke="#FFF0B8" strokeWidth="2.5" />
            <circle r="22" fill="none" stroke="#8C621C" strokeWidth="1.2" opacity="0.65" />
            <text
              x="0"
              y="12"
              textAnchor="middle"
              fill="#5B3A0B"
              fontFamily="Unbounded, sans-serif"
              fontWeight="800"
              fontSize="32"
            >
              ?
            </text>
          </g>
          {locked && <LockIcon x={34} y={32} color="#D4AF61" />}
          {ready && <ReadyRibbon x={174} y={16} gradId={ribbonId} />}
        </svg>
      );
    }
  }
}

export function DoorCard({ item, index, isWobbling, isOpening, onTap }: DoorCardProps) {
  const isWide = item.day === 7;
  const baseTilt = TILTS[index] ?? 0;
  const dayDateNum = 24 + item.day;

  const stateLabel =
    item.state === 'locked'
      ? 'закрыта'
      : item.state === 'ready'
        ? 'готова к открытию'
        : 'открыта';

  return (
    <motion.div
      className={`door-slot ${isWide ? 'door-slot--wide' : ''}`}
      initial={{ opacity: 0, y: 26, scale: 0.84 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{
        type: 'spring',
        stiffness: 260,
        damping: 20,
        delay: 0.14 + index * 0.06,
      }}
    >
      <motion.button
        type="button"
        className={`door-button ${isWide ? 'door-button--wide' : ''} door-button--${item.state}`}
        style={{ transformOrigin: 'left center' }}
        aria-label={`День ${dayDateNum} декабря — ${stateLabel}`}
        onClick={() => onTap(item)}
        animate={
          isOpening
            ? {
                rotateY: -102,
                rotate: 0,
                scale: 1.04,
                opacity: 0.15,
              }
            : isWobbling
              ? {
                  rotate: [
                    baseTilt,
                    baseTilt - 6,
                    baseTilt + 6,
                    baseTilt - 4,
                    baseTilt + 4,
                    baseTilt - 1.5,
                    baseTilt,
                  ],
                }
              : {
                  rotate: baseTilt,
                  rotateY: 0,
                  scale: 1,
                  opacity: 1,
                }
        }
        whileTap={item.state === 'locked' ? undefined : { scale: 0.96 }}
        transition={
          isOpening
            ? { duration: 0.62, ease: [0.22, 1, 0.36, 1] }
            : isWobbling
              ? { duration: 0.45, ease: 'easeInOut' }
              : { type: 'spring', stiffness: 320, damping: 24 }
        }
      >
        {renderDoorArt(item.day, item.state)}

        {item.state === 'opened' && (
          <span className="door-opened-stamp">✓ открыто</span>
        )}

        {isOpening && (
          <motion.span
            className="door-flash"
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: [0, 1, 0], scale: [0.6, 1.35, 1.6] }}
            transition={{ duration: 0.55 }}
          />
        )}
      </motion.button>
    </motion.div>
  );
}
