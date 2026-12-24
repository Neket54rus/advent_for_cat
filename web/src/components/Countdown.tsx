import { useEffect, useRef, useState } from 'react';
import type { DayItem } from '../api';

interface CountdownProps {
  days: DayItem[];
  serverOffsetMs: number;
  onReachZero: () => void;
}

function formatHms(diffMs: number): string {
  const totalSec = Math.max(0, Math.floor(diffMs / 1000));
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return [hours, minutes, seconds]
    .map((v) => String(v).padStart(2, '0'))
    .join(' : ');
}

export function Countdown({ days, serverOffsetMs, onReachZero }: CountdownProps) {
  const [tick, setTick] = useState(0);
  const triggeredTargetRef = useRef<number | null>(null);

  const nowMs = Date.now() + serverOffsetMs;

  const nextLocked = days
    .filter((d) => Date.parse(d.unlockAt) > nowMs)
    .sort((a, b) => Date.parse(a.unlockAt) - Date.parse(b.unlockAt))[0];

  const day7 = days.find((d) => d.day === 7);
  const newYearMs = day7 ? Date.parse(day7.unlockAt) + 24 * 60 * 60 * 1000 : null;

  let label = 'До следующего подарка';
  let display = '00 : 00 : 00';
  let targetMs: number | null = null;
  let celebrate = false;

  if (nextLocked) {
    targetMs = Date.parse(nextLocked.unlockAt);
    label = 'До следующего подарка';
    display = formatHms(targetMs - nowMs);
  } else if (newYearMs !== null && nowMs < newYearMs) {
    targetMs = newYearMs;
    label = 'До Нового года';
    display = formatHms(newYearMs - nowMs);
  } else {
    celebrate = true;
    label = 'Праздник наступил';
    display = 'С Новым годом! 🎆';
  }

  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!nextLocked) return;
    const target = Date.parse(nextLocked.unlockAt);
    const remaining = target - (Date.now() + serverOffsetMs);
    if (remaining <= 0 && triggeredTargetRef.current !== target) {
      triggeredTargetRef.current = target;
      onReachZero();
    }
  }, [tick, nextLocked, serverOffsetMs, onReachZero]);

  return (
    <div className="countdown-pill" role="status" aria-live="polite">
      {!celebrate && <div className="countdown-label">{label}</div>}
      <div
        className="countdown-digits"
        style={celebrate ? { fontSize: '16px', letterSpacing: '0.02em' } : undefined}
      >
        {display}
      </div>
    </div>
  );
}
