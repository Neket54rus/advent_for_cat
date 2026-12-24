import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import confetti from 'canvas-confetti';
import type { CertificateContent } from '../api';
import { formatDateRu, MONTHS_NOMINATIVE, parseYearMonth, toIsoDate } from '../dates';
import { hapticNotification, hapticSelection, isInsideTelegram } from '../tg';

interface DatePickerScreenProps {
  day: number;
  content: CertificateContent;
  initialDate: string | null;
  dateRange: { min: string; max: string };
  onBack: () => void;
  onConfirm: (date: string) => Promise<boolean>;
}

const WEEKDAYS = ['ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ', 'ВС'];

export function DatePickerScreen({
  day,
  content,
  initialDate,
  dateRange,
  onBack,
  onConfirm,
}: DatePickerScreenProps) {
  const minYm = parseYearMonth(dateRange.min);
  const maxYm = parseYearMonth(dateRange.max);
  const initialYm = initialDate ? parseYearMonth(initialDate) : minYm;

  const [viewYear, setViewYear] = useState(initialYm.year);
  const [viewMonth, setViewMonth] = useState(initialYm.month);
  const [selected, setSelected] = useState<string | null>(initialDate);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canPrev =
    viewYear > minYm.year || (viewYear === minYm.year && viewMonth > minYm.month);
  const canNext =
    viewYear < maxYm.year || (viewYear === maxYm.year && viewMonth < maxYm.month);

  const cells = useMemo(() => {
    const first = new Date(Date.UTC(viewYear, viewMonth, 1));
    // Monday-first offset: JS getUTCDay() is 0=Sun..6=Sat -> (d+6)%7 gives 0=Mon..6=Sun
    const leadBlanks = (first.getUTCDay() + 6) % 7;
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();

    const list: ({ iso: string; num: number; disabled: boolean; isToday: boolean } | null)[] = [];
    for (let i = 0; i < leadBlanks; i++) list.push(null);

    for (let d = 1; d <= daysInMonth; d++) {
      const iso = toIsoDate(viewYear, viewMonth, d);
      const disabled = iso < dateRange.min || iso > dateRange.max;
      list.push({
        iso,
        num: d,
        disabled,
        isToday: iso === dateRange.min,
      });
    }
    return list;
  }, [viewYear, viewMonth, dateRange.min, dateRange.max]);

  const shiftMonth = (delta: number) => {
    const next = new Date(Date.UTC(viewYear, viewMonth + delta, 1));
    setViewYear(next.getUTCFullYear());
    setViewMonth(next.getUTCMonth());
    hapticSelection();
  };

  const handleSave = async () => {
    if (!selected || saving) return;
    setSaving(true);
    setError(null);
    const ok = await onConfirm(selected);
    setSaving(false);

    if (ok) {
      hapticNotification('success');
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        void confetti({
          particleCount: 45,
          spread: 60,
          origin: { y: 0.72 },
          colors: ['#F4A7B9', '#D4AF61', '#FBEDE6'],
        });
      }
    } else {
      hapticNotification('error');
      setError('Не удалось сохранить дату. Попробуй ещё раз.');
    }
  };

  const theme = day >= 1 && day <= 5 ? `d${day}` : 'd4';

  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 14 }}
      transition={{ duration: 0.24 }}
      style={{ display: 'flex', flexDirection: 'column', flex: 1 }}
    >
      <header className="screen-header">
        {!isInsideTelegram() && (
          <button type="button" className="screen-back" onClick={onBack}>
            ‹ Назад
          </button>
        )}
        <div className="screen-title">{24 + day} декабря</div>
      </header>

      {/* Ticket-framed calendar in the day's door palette (date only, no time picker) */}
      <div className={`calendar-ticket calendar-ticket--${theme}`}>
        <div className="cal-kicker">{content.title}</div>
        <div className="cal-subkicker">Выбери дату</div>

        <div className="cal-nav">
          <button
            type="button"
            className="cal-nav-btn"
            aria-label="Предыдущий месяц"
            disabled={!canPrev}
            onClick={() => shiftMonth(-1)}
          >
            ‹
          </button>
          <div className="cal-month">
            {MONTHS_NOMINATIVE[viewMonth]} {viewYear}
          </div>
          <button
            type="button"
            className="cal-nav-btn"
            aria-label="Следующий месяц"
            disabled={!canNext}
            onClick={() => shiftMonth(1)}
          >
            ›
          </button>
        </div>

        <div className="cal-weekdays" aria-hidden="true">
          {WEEKDAYS.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>

        <div className="cal-grid" role="grid" aria-label="Календарь">
          {cells.map((cell, idx) => {
            if (!cell) return <span key={`empty-${idx}`} />;
            const isSelected = selected === cell.iso;
            return (
              <button
                key={cell.iso}
                type="button"
                disabled={cell.disabled}
                aria-pressed={isSelected}
                aria-label={formatDateRu(cell.iso)}
                className={`cal-day ${cell.disabled ? 'cal-day--disabled' : ''} ${
                  isSelected ? 'cal-day--selected' : ''
                }`}
                onClick={() => {
                  hapticSelection();
                  setSelected(cell.iso);
                }}
              >
                <span>{cell.num}</span>
                {cell.isToday && <span className="cal-today-dot" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <p className="cta-caption" style={{ color: '#F4A7B9', marginBottom: 10 }}>
          {error}
        </p>
      )}

      <div style={{ marginTop: 'auto' }}>
        <button
          type="button"
          className="primary-btn"
          disabled={!selected || saving}
          onClick={() => void handleSave()}
        >
          {saving
            ? 'Сохраняем…'
            : selected
              ? `Выбрать ${formatDateRu(selected)}`
              : 'Выбери дату'}
        </button>
      </div>
    </motion.section>
  );
}
