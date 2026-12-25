import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

export type ReminderKind = 'eve' | 'day';

export interface ActivationRecord {
  day: number;
  scheduledFor: string | null;
  updatedAt: string;
  used: boolean;
}

export class AdventDb {
  private db: Database.Database;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new Database(dbPath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('busy_timeout = 5000');

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS openings (
        day INTEGER PRIMARY KEY,
        opened_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS activations (
        day INTEGER PRIMARY KEY,
        scheduled_for TEXT,
        updated_at TEXT NOT NULL,
        used INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS subscribers (
        tg_id INTEGER PRIMARY KEY,
        started_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS notified (
        day INTEGER PRIMARY KEY
      );
      CREATE TABLE IF NOT EXISTS reminders (
        day INTEGER NOT NULL,
        scheduled_for TEXT NOT NULL,
        kind TEXT NOT NULL,
        PRIMARY KEY (day, scheduled_for, kind)
      );
    `);
  }

  getOpenings(): Map<number, string> {
    const rows = this.db
      .prepare('SELECT day, opened_at FROM openings')
      .all() as { day: number; opened_at: string }[];
    const map = new Map<number, string>();
    for (const r of rows) map.set(r.day, r.opened_at);
    return map;
  }

  isOpened(day: number): boolean {
    const row = this.db
      .prepare('SELECT 1 FROM openings WHERE day = ?')
      .get(day);
    return Boolean(row);
  }

  recordOpening(day: number, openedAtIso: string): boolean {
    const res = this.db
      .prepare('INSERT OR IGNORE INTO openings (day, opened_at) VALUES (?, ?)')
      .run(day, openedAtIso);
    return res.changes > 0;
  }

  getActivations(): Map<number, ActivationRecord> {
    const rows = this.db
      .prepare('SELECT day, scheduled_for, updated_at, used FROM activations')
      .all() as { day: number; scheduled_for: string | null; updated_at: string; used: number }[];
    const map = new Map<number, ActivationRecord>();
    for (const r of rows) {
      map.set(r.day, {
        day: r.day,
        scheduledFor: r.scheduled_for,
        updatedAt: r.updated_at,
        used: r.used === 1,
      });
    }
    return map;
  }

  getActivation(day: number): ActivationRecord | null {
    const r = this.db
      .prepare('SELECT day, scheduled_for, updated_at, used FROM activations WHERE day = ?')
      .get(day) as { day: number; scheduled_for: string | null; updated_at: string; used: number } | undefined;
    if (!r) return null;
    return {
      day: r.day,
      scheduledFor: r.scheduled_for,
      updatedAt: r.updated_at,
      used: r.used === 1,
    };
  }

  upsertActivation(day: number, scheduledFor: string, updatedAtIso: string): { prevDate: string | null } {
    const prev = this.getActivation(day);
    this.db
      .prepare(
        `INSERT INTO activations (day, scheduled_for, updated_at, used)
         VALUES (?, ?, ?, 0)
         ON CONFLICT(day) DO UPDATE SET scheduled_for = excluded.scheduled_for, updated_at = excluded.updated_at`,
      )
      .run(day, scheduledFor, updatedAtIso);
    this.db
      .prepare('DELETE FROM reminders WHERE day = ? AND scheduled_for != ?')
      .run(day, scheduledFor);
    return { prevDate: prev?.scheduledFor ?? null };
  }

  markUsed(day: number, updatedAtIso: string): void {
    this.db
      .prepare(
        `INSERT INTO activations (day, scheduled_for, updated_at, used)
         VALUES (?, NULL, ?, 1)
         ON CONFLICT(day) DO UPDATE SET used = 1, updated_at = excluded.updated_at`,
      )
      .run(day, updatedAtIso);
  }

  upsertSubscriber(tgId: number, startedAtIso: string): boolean {
    const res = this.db
      .prepare(
        `INSERT INTO subscribers (tg_id, started_at)
         VALUES (?, ?)
         ON CONFLICT(tg_id) DO NOTHING`,
      )
      .run(tgId, startedAtIso);
    return res.changes > 0;
  }

  isSubscriber(tgId: number): boolean {
    const row = this.db
      .prepare('SELECT 1 FROM subscribers WHERE tg_id = ?')
      .get(tgId);
    return Boolean(row);
  }

  getSubscriberIds(): number[] {
    const rows = this.db
      .prepare('SELECT tg_id FROM subscribers')
      .all() as { tg_id: number }[];
    return rows.map((r) => r.tg_id);
  }

  getNotifiedDays(): Set<number> {
    const rows = this.db
      .prepare('SELECT day FROM notified')
      .all() as { day: number }[];
    return new Set(rows.map((r) => r.day));
  }

  markNotified(day: number): void {
    this.db.prepare('INSERT OR IGNORE INTO notified (day) VALUES (?)').run(day);
  }

  hasReminderSent(day: number, scheduledFor: string, kind: ReminderKind): boolean {
    const row = this.db
      .prepare('SELECT 1 FROM reminders WHERE day = ? AND scheduled_for = ? AND kind = ?')
      .get(day, scheduledFor, kind);
    return Boolean(row);
  }

  markReminderSent(day: number, scheduledFor: string, kind: ReminderKind): void {
    this.db
      .prepare('INSERT OR IGNORE INTO reminders (day, scheduled_for, kind) VALUES (?, ?, ?)')
      .run(day, scheduledFor, kind);
  }

  resetAll(): void {
    const tx = this.db.transaction(() => {
      this.db.prepare('DELETE FROM openings').run();
      this.db.prepare('DELETE FROM activations').run();
      this.db.prepare('DELETE FROM notified').run();
      this.db.prepare('DELETE FROM reminders').run();
    });
    tx();
  }

  close(): void {
    this.db.close();
  }
}
