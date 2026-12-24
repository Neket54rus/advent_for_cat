import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig } from 'motion/react';
import {
  ApiError,
  fetchState,
  openDay,
  saveActivation,
  type DayItem,
  type OpenedDay,
  type StateResponse,
} from './api';
import { CalendarScreen } from './components/CalendarScreen';
import { CertificateScreen } from './components/CertificateScreen';
import { DatePickerScreen } from './components/DatePickerScreen';
import { HiddenGuestScreen } from './components/HiddenGuestScreen';
import { LetterScreen } from './components/LetterScreen';
import { SparkleBackdrop } from './components/SparkleBackdrop';
import { TeaserScreen } from './components/TeaserScreen';
import { getWebApp } from './tg';

type View =
  | { screen: 'calendar' }
  | { screen: 'day'; day: number; justOpened?: boolean }
  | { screen: 'datepicker'; day: number };

export function App() {
  const [state, setState] = useState<StateResponse | null>(null);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [authRequired, setAuthRequired] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [view, setView] = useState<View>({ screen: 'calendar' });

  const loadState = useCallback(async () => {
    try {
      const data = await fetchState();
      setServerOffsetMs(data.serverNow - Date.now());
      setState(data);
      setAuthRequired(false);
      setLoadError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setAuthRequired(true);
      } else {
        setLoadError('Не удалось загрузить календарь. Проверь соединение.');
      }
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  const handleBack = useCallback(() => {
    setView((prev) => {
      if (prev.screen === 'datepicker') {
        return { screen: 'day', day: prev.day };
      }
      return { screen: 'calendar' };
    });
  }, []);

  // Sync Telegram native BackButton
  useEffect(() => {
    const bb = getWebApp()?.BackButton;
    if (!bb) return;

    if (view.screen === 'calendar') {
      bb.hide();
      return;
    }

    bb.show();
    bb.onClick(handleBack);
    return () => {
      bb.offClick(handleBack);
    };
  }, [view.screen, handleBack]);

  const handleOpenReadyDay = useCallback(async (dayNum: number): Promise<boolean> => {
    try {
      const opened: OpenedDay = await openDay(dayNum);
      setState((prev) => {
        if (!prev) return prev;
        const days: DayItem[] = prev.days.map((d) => (d.day === dayNum ? opened : d));
        return { ...prev, days };
      });
      setView({ screen: 'day', day: dayNum, justOpened: true });
      return true;
    } catch {
      void loadState();
      return false;
    }
  }, [loadState]);

  const handleSaveDate = useCallback(
    async (dayNum: number, date: string): Promise<boolean> => {
      try {
        const res = await saveActivation(dayNum, date);
        setState((prev) => {
          if (!prev) return prev;
          const days: DayItem[] = prev.days.map((d) =>
            d.day === dayNum && d.state === 'opened'
              ? { ...d, activation: res.activation }
              : d,
          );
          return { ...prev, days };
        });
        setView({ screen: 'day', day: dayNum });
        return true;
      } catch {
        return false;
      }
    },
    [],
  );

  const selectedDay =
    view.screen !== 'calendar' && state
      ? state.days.find((d): d is OpenedDay => d.day === view.day && d.state === 'opened')
      : undefined;

  return (
    <MotionConfig reducedMotion="user">
      <SparkleBackdrop />
      <div className="app-shell">
        {authRequired ? (
          <div className="center-screen">
            <div className="center-card">
              <div style={{ fontSize: 40 }} aria-hidden="true">
                🎄
              </div>
              <h2>Открой меня в Telegram 🎄</h2>
              <p>Этот адвент-календарь работает только внутри Telegram Mini App.</p>
            </div>
          </div>
        ) : loadError ? (
          <div className="center-screen">
            <div className="center-card">
              <h2>Упс…</h2>
              <p style={{ marginBottom: 18 }}>{loadError}</p>
              <button
                type="button"
                className="primary-btn"
                onClick={() => void loadState()}
              >
                Попробовать снова
              </button>
            </div>
          </div>
        ) : !state ? (
          <div className="center-screen">
            <div className="countdown-label" style={{ opacity: 0.75 }}>
              Загружаем волшебство…
            </div>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            {view.screen === 'calendar' && (
              <CalendarScreen
                key="calendar"
                days={state.days}
                role={state.role}
                serverOffsetMs={serverOffsetMs}
                onRefreshState={() => void loadState()}
                onOpenReadyDay={handleOpenReadyDay}
                onSelectOpenedDay={(day) => setView({ screen: 'day', day })}
              />
            )}

            {view.screen === 'day' && selectedDay && (
              selectedDay.hidden ? (
                <HiddenGuestScreen
                  key={`hidden-${selectedDay.day}`}
                  day={selectedDay.day}
                  onBack={handleBack}
                />
              ) : selectedDay.content?.type === 'certificate' ? (
                <CertificateScreen
                  key={`cert-${selectedDay.day}`}
                  day={selectedDay.day}
                  content={selectedDay.content}
                  role={state.role}
                  activation={selectedDay.activation}
                  onBack={handleBack}
                  onActivate={() => setView({ screen: 'datepicker', day: selectedDay.day })}
                />
              ) : selectedDay.content?.type === 'letter' ? (
                <LetterScreen
                  key={`letter-${selectedDay.day}`}
                  day={selectedDay.day}
                  content={selectedDay.content}
                  onBack={handleBack}
                />
              ) : selectedDay.content?.type === 'teaser' ? (
                <TeaserScreen
                  key={`teaser-${selectedDay.day}`}
                  day={selectedDay.day}
                  content={selectedDay.content}
                  justOpened={Boolean(view.justOpened)}
                  onBack={handleBack}
                />
              ) : null
            )}

            {view.screen === 'datepicker' &&
              selectedDay &&
              selectedDay.content?.type === 'certificate' &&
              state.role === 'owner' &&
              state.dateRange && (
                <DatePickerScreen
                  key={`dp-${selectedDay.day}`}
                  day={selectedDay.day}
                  content={selectedDay.content}
                  initialDate={selectedDay.activation?.scheduledFor ?? null}
                  dateRange={state.dateRange}
                  onBack={handleBack}
                  onConfirm={(date) => handleSaveDate(selectedDay.day, date)}
                />
              )}
          </AnimatePresence>
        )}
      </div>
    </MotionConfig>
  );
}
