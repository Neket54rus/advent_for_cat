import type { LoadedContent, LoadedDay } from './content.js';
import type { AdventDb, ReminderKind } from './db.js';
import { atLocalTimeUtcMs, isValidDateString, shiftDate, todayInTz } from './time.js';

const REMINDER_TIME = '10:00';

export interface ReminderPayload {
  day: number;
  title: string;
  date: string;
  kind: ReminderKind;
}

export interface SchedulerDeps {
  content: LoadedContent;
  db: AdventDb;
  tzOffset: string;
  notifyOwnerDoorUnlocked: (days: LoadedDay[]) => Promise<boolean>;
  notifyActivationReminder: (payload: ReminderPayload) => Promise<boolean>;
  now?: () => number;
  intervalMs?: number;
}

export async function runSchedulerTick(deps: SchedulerDeps): Promise<void> {
  const { content, db, tzOffset, notifyOwnerDoorUnlocked, notifyActivationReminder } = deps;
  const nowMs = (deps.now ?? (() => Date.now()))();

  const notified = db.getNotifiedDays();
  const dueDays = content.days.filter(
    (d) => nowMs >= d.unlockAtMs && !notified.has(d.day),
  );
  if (dueDays.length > 0) {
    const sent = await notifyOwnerDoorUnlocked(dueDays);
    if (sent) {
      for (const d of dueDays) {
        db.markNotified(d.day);
      }
    }
  }

  const today = todayInTz(nowMs, tzOffset);
  for (const act of db.getActivations().values()) {
    if (act.used || !act.scheduledFor || !isValidDateString(act.scheduledFor)) continue;
    if (!db.isOpened(act.day)) continue;
    const day = content.byDay.get(act.day);
    if (!day || day.type !== 'certificate') continue;

    const eveDate = shiftDate(act.scheduledFor, -1);
    let kind: ReminderKind | null = null;
    if (today === eveDate) {
      kind = 'eve';
    } else if (today === act.scheduledFor) {
      kind = 'day';
    } else {
      continue;
    }

    const triggerMs = atLocalTimeUtcMs(today, REMINDER_TIME, tzOffset);
    if (nowMs < triggerMs) continue;

    // Skip reminder if the date was just set/changed after today's reminder time
    const updatedMs = Date.parse(act.updatedAt);
    if (Number.isFinite(updatedMs) && updatedMs >= triggerMs) continue;

    if (db.hasReminderSent(act.day, act.scheduledFor, kind)) continue;

    const sent = await notifyActivationReminder({
      day: act.day,
      title: day.title,
      date: act.scheduledFor,
      kind,
    });
    if (sent) {
      db.markReminderSent(act.day, act.scheduledFor, kind);
    }
  }
}

export function startScheduler(deps: SchedulerDeps): () => void {
  const intervalMs = deps.intervalMs ?? 30_000;
  let running = false;

  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await runSchedulerTick(deps);
    } finally {
      running = false;
    }
  };

  const timer = setInterval(() => {
    void tick();
  }, intervalMs);
  void tick();

  return () => clearInterval(timer);
}
