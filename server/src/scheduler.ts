import type { LoadedContent } from './content.js';
import type { AdventDb } from './db.js';

export function startScheduler(deps: {
  content: LoadedContent;
  db: AdventDb;
  notifyOwnerDoorUnlocked: () => Promise<boolean>;
  now?: () => number;
  intervalMs?: number;
}): () => void {
  const { content, db, notifyOwnerDoorUnlocked } = deps;
  const getNow = deps.now ?? (() => Date.now());
  const intervalMs = deps.intervalMs ?? 30_000;
  let running = false;

  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const nowMs = getNow();
      const notified = db.getNotifiedDays();
      const dueDays = content.days.filter(
        (d) => nowMs >= d.unlockAtMs && !notified.has(d.day),
      );
      if (dueDays.length === 0) return;

      const sent = await notifyOwnerDoorUnlocked();
      if (sent) {
        for (const d of dueDays) {
          db.markNotified(d.day);
        }
      }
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
