import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { createApp, formatActivationMessage, PARTNER_DATE, type Notifier } from '../app.js';
import { verifyInitData } from '../auth.js';
import { applyAdminDate, formatDoorUnlockedMessage } from '../bot.js';
import { loadConfig, type Config } from '../config.js';
import { parseContentJson } from '../content.js';
import { AdventDb } from '../db.js';
import { runSchedulerTick, type ReminderPayload } from '../scheduler.js';
import { unlockAtUtcMs } from '../time.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const exampleContentRaw = fs.readFileSync(
  path.resolve(__dirname, '../../../content/content.example.json'),
  'utf8',
);

const BOT_TOKEN = '123456:TEST_BOT_TOKEN_SECRET';
const OWNER_ID = 1001;
const ADMIN_ID = 2002;
const GUEST_ID = 3003;

function signInitData(userId: number, botToken: string, authDateSec: number): string {
  const params = new URLSearchParams();
  params.set('auth_date', String(authDateSec));
  params.set('query_id', 'AAHdF6IQAAAAAN0XohDhrOrc');
  params.set('user', JSON.stringify({ id: userId, first_name: 'Test' }));

  const pairs = Array.from(params.entries())
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join('\n');

  const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const hash = crypto.createHmac('sha256', secret).update(pairs).digest('hex');
  params.set('hash', hash);
  return params.toString();
}

function makeTestEnv(nowIso: string) {
  let currentNowMs = Date.parse(nowIso);
  const config: Config = {
    nodeEnv: 'test',
    isProd: false,
    botToken: BOT_TOKEN,
    ownerTgId: OWNER_ID,
    adminTgId: ADMIN_ID,
    webappUrl: 'https://advent.example.com',
    tzOffset: '+07:00',
    dataDir: '/tmp/advent-test',
    port: 3000,
  };
  const content = parseContentJson(exampleContentRaw, config.tzOffset);
  const db = new AdventDb(':memory:');
  const notifier: Notifier = {
    notifyOpened: vi.fn(),
    notifyActivation: vi.fn(),
    notifyEarlyAttempt: vi.fn(),
  };
  const app = createApp({
    config,
    content,
    db,
    notifier,
    now: () => currentNowMs,
  });

  const authHeader = (userId: number) => ({
    Authorization: `tma ${signInitData(userId, BOT_TOKEN, Math.floor(currentNowMs / 1000))}`,
  });

  return {
    app,
    db,
    notifier,
    content,
    authHeader,
    setNow: (iso: string) => {
      currentNowMs = Date.parse(iso);
    },
  };
}

describe('Telegram initData verification', () => {
  const nowMs = Date.parse('2026-12-25T10:00:00+07:00');
  const nowSec = Math.floor(nowMs / 1000);

  it('accepts valid initData', () => {
    const raw = signInitData(OWNER_ID, BOT_TOKEN, nowSec - 60);
    expect(verifyInitData(raw, BOT_TOKEN, nowMs)).toEqual({ userId: OWNER_ID });
  });

  it('rejects tampered user.id', () => {
    const raw = signInitData(GUEST_ID, BOT_TOKEN, nowSec - 60);
    const params = new URLSearchParams(raw);
    params.set('user', JSON.stringify({ id: OWNER_ID, first_name: 'Hacker' }));
    expect(verifyInitData(params.toString(), BOT_TOKEN, nowMs)).toBeNull();
  });

  it('rejects expired auth_date (>24h)', () => {
    const raw = signInitData(OWNER_ID, BOT_TOKEN, nowSec - 24 * 60 * 60 - 1);
    expect(verifyInitData(raw, BOT_TOKEN, nowMs)).toBeNull();
  });

  it('rejects initData without hash', () => {
    const raw = signInitData(OWNER_ID, BOT_TOKEN, nowSec - 10);
    const params = new URLSearchParams(raw);
    params.delete('hash');
    expect(verifyInitData(params.toString(), BOT_TOKEN, nowMs)).toBeNull();
  });
});

describe('unlock_at and boundary door states (UTC+7)', () => {
  it('computes unlock_at at 00:00:00+07:00 accurately', () => {
    expect(new Date(unlockAtUtcMs('2026-12-25', '+07:00')).toISOString()).toBe(
      '2026-12-24T17:00:00.000Z',
    );
  });

  it('keeps day 1 locked at 23:59:59+07:00 and ready at 00:00:00+07:00', async () => {
    const env = makeTestEnv('2026-12-24T23:59:59+07:00');

    const resBefore = await env.app.request('/api/state', {
      headers: env.authHeader(OWNER_ID),
    });
    const beforeJson = (await resBefore.json()) as { days: Record<string, unknown>[] };
    expect(beforeJson.days[0].state).toBe('locked');
    expect(Object.keys(beforeJson.days[0]).sort()).toEqual(['day', 'state', 'unlockAt']);

    env.setNow('2026-12-25T00:00:00+07:00');
    const resExact = await env.app.request('/api/state', {
      headers: env.authHeader(OWNER_ID),
    });
    const exactJson = (await resExact.json()) as { days: Record<string, unknown>[] };
    expect(exactJson.days[0].state).toBe('ready');
    expect(Object.keys(exactJson.days[0]).sort()).toEqual(['day', 'state', 'unlockAt']);
    env.db.close();
  });
});

describe('GET /api/state security and role projections', () => {
  it('returns strictly day/state/unlockAt for locked and ready days and strips sensitive data for guests', async () => {
    const env = makeTestEnv('2026-12-27T12:00:00+07:00');

    // Owner opens day 1 (public certificate) and day 3 (guestHidden certificate), leaves day 2 ready
    await env.app.request('/api/days/1/open', {
      method: 'POST',
      headers: env.authHeader(OWNER_ID),
    });
    await env.app.request('/api/days/1/activation', {
      method: 'PUT',
      headers: { ...env.authHeader(OWNER_ID), 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: '2027-01-03' }),
    });
    await env.app.request('/api/days/3/open', {
      method: 'POST',
      headers: env.authHeader(OWNER_ID),
    });

    // Owner view
    const ownerRes = await env.app.request('/api/state', {
      headers: env.authHeader(OWNER_ID),
    });
    expect(ownerRes.status).toBe(200);
    expect(ownerRes.headers.get('cache-control')).toBe('no-store');
    const ownerJson = (await ownerRes.json()) as {
      role: string;
      dateRange?: unknown;
      days: Record<string, unknown>[];
    };
    expect(ownerJson.role).toBe('owner');
    expect(ownerJson.dateRange).toBeDefined();
    expect(ownerJson.days[0].activation).toEqual({ scheduledFor: '2027-01-03', used: false });
    expect(ownerJson.days[1]).toEqual({
      day: 2,
      state: 'ready',
      unlockAt: '2026-12-25T17:00:00.000Z',
    });
    // Locked days 4..7 must contain ONLY day, state, unlockAt
    for (const locked of ownerJson.days.slice(3)) {
      expect(Object.keys(locked).sort()).toEqual(['day', 'state', 'unlockAt']);
      expect(locked.state).toBe('locked');
    }

    // Guest view
    const guestRes = await env.app.request('/api/state', {
      headers: env.authHeader(GUEST_ID),
    });
    const guestRaw = await guestRes.text();
    const guestJson = JSON.parse(guestRaw) as {
      role: string;
      dateRange?: unknown;
      days: Record<string, unknown>[];
    };
    expect(guestJson.role).toBe('guest');
    expect(guestJson.dateRange).toBeUndefined();
    // Day 1 opened: content visible, NO activation/scheduledFor/openedAt/used
    expect(guestJson.days[0].content).toBeDefined();
    expect(guestJson.days[0].activation).toBeUndefined();
    expect(guestJson.days[0].scheduledFor).toBeUndefined();
    expect(guestJson.days[0].openedAt).toBeUndefined();
    expect(guestRaw).not.toContain('2027-01-03');
    // Day 2 ready for owner looks locked for guest
    expect(guestJson.days[1]).toEqual({
      day: 2,
      state: 'locked',
      unlockAt: '2026-12-25T17:00:00.000Z',
    });
    // Day 3 guestHidden: hidden=true and no content leaked
    expect(guestJson.days[2]).toEqual({
      day: 3,
      state: 'opened',
      unlockAt: '2026-12-26T17:00:00.000Z',
      hidden: true,
    });
    expect(guestRaw).not.toContain(env.content.byDay.get(3)!.title);
    // Locked days 4..7 leak nothing
    for (const d of [4, 5, 6, 7]) {
      const title = env.content.byDay.get(d)!.title;
      if (title.length > 2) expect(guestRaw).not.toContain(title);
    }

    env.db.close();
  });

  it('rejects unauthenticated requests with 401', async () => {
    const env = makeTestEnv('2026-12-25T10:00:00+07:00');
    const res = await env.app.request('/api/state');
    expect(res.status).toBe(401);
    env.db.close();
  });
});

describe('POST /api/days/:day/open', () => {
  it('forbids guest, forbids locked (notifying admin), opens ready idempotently', async () => {
    const env = makeTestEnv('2026-12-25T08:00:00+07:00');

    // Guest cannot open ready day 1
    const guestRes = await env.app.request('/api/days/1/open', {
      method: 'POST',
      headers: env.authHeader(GUEST_ID),
    });
    expect(guestRes.status).toBe(403);

    // Admin cannot open ready day 1 either
    const adminRes = await env.app.request('/api/days/1/open', {
      method: 'POST',
      headers: env.authHeader(ADMIN_ID),
    });
    expect(adminRes.status).toBe(403);

    // Owner tries locked day 2 -> 403 + early attempt notification
    const lockedRes = await env.app.request('/api/days/2/open', {
      method: 'POST',
      headers: env.authHeader(OWNER_ID),
    });
    expect(lockedRes.status).toBe(403);
    expect(env.notifier.notifyEarlyAttempt).toHaveBeenCalledWith(2);

    // Owner opens ready day 1 -> 200 + notification
    const open1 = await env.app.request('/api/days/1/open', {
      method: 'POST',
      headers: env.authHeader(OWNER_ID),
    });
    expect(open1.status).toBe(200);
    const body1 = (await open1.json()) as { state: string; content: { title: string } };
    expect(body1.state).toBe('opened');
    expect(body1.content.title).toBe('Сертификат на массаж');
    expect(env.notifier.notifyOpened).toHaveBeenCalledTimes(1);

    // Second open is idempotent and does not re-notify
    const open2 = await env.app.request('/api/days/1/open', {
      method: 'POST',
      headers: env.authHeader(OWNER_ID),
    });
    expect(open2.status).toBe(200);
    expect(env.notifier.notifyOpened).toHaveBeenCalledTimes(1);

    env.db.close();
  });
});

describe('PUT /api/days/:day/activation', () => {
  it('validates role, opened status, gift type, date format/range, and allows rescheduling', async () => {
    const env = makeTestEnv('2026-12-30T12:00:00+07:00');

    // Unopened day 1 -> 403
    const unopened = await env.app.request('/api/days/1/activation', {
      method: 'PUT',
      headers: { ...env.authHeader(OWNER_ID), 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: '2027-01-05' }),
    });
    expect(unopened.status).toBe(403);

    // Open day 1 (certificate) and day 6 (letter)
    await env.app.request('/api/days/1/open', { method: 'POST', headers: env.authHeader(OWNER_ID) });
    await env.app.request('/api/days/6/open', { method: 'POST', headers: env.authHeader(OWNER_ID) });

    // Guest cannot activate
    const guestRes = await env.app.request('/api/days/1/activation', {
      method: 'PUT',
      headers: { ...env.authHeader(GUEST_ID), 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: '2027-01-05' }),
    });
    expect(guestRes.status).toBe(403);

    // Non-certificate (letter) -> 400
    const nonCert = await env.app.request('/api/days/6/activation', {
      method: 'PUT',
      headers: { ...env.authHeader(OWNER_ID), 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: '2027-01-05' }),
    });
    expect(nonCert.status).toBe(400);

    // Past date (today in UTC+7 is 2026-12-30) -> 400
    const past = await env.app.request('/api/days/1/activation', {
      method: 'PUT',
      headers: { ...env.authHeader(OWNER_ID), 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: '2026-12-29' }),
    });
    expect(past.status).toBe(400);

    // Impossible date & bad format -> 400
    for (const bad of ['2027-02-29', '2027-13-01', '2027-1-5', 'not-a-date', '2027-03-01']) {
      const res = await env.app.request('/api/days/1/activation', {
        method: 'PUT',
        headers: { ...env.authHeader(OWNER_ID), 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: bad }),
      });
      expect(res.status, `expected 400 for ${bad}`).toBe(400);
    }

    // Valid activation -> 200
    const ok1 = await env.app.request('/api/days/1/activation', {
      method: 'PUT',
      headers: { ...env.authHeader(OWNER_ID), 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: '2027-01-02' }),
    });
    expect(ok1.status).toBe(200);
    expect(env.notifier.notifyActivation).toHaveBeenLastCalledWith(
      'Сертификат на массаж',
      '2027-01-02',
      null,
    );

    // Reschedule -> 200 with prevDate
    const ok2 = await env.app.request('/api/days/1/activation', {
      method: 'PUT',
      headers: { ...env.authHeader(OWNER_ID), 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: '2027-01-03' }),
    });
    expect(ok2.status).toBe(200);
    expect(env.notifier.notifyActivation).toHaveBeenLastCalledWith(
      'Сертификат на массаж',
      '2027-01-03',
      '2027-01-02',
    );

    // Delegate choice to partner -> 200 with prevDate
    const okPartner = await env.app.request('/api/days/1/activation', {
      method: 'PUT',
      headers: { ...env.authHeader(OWNER_ID), 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: PARTNER_DATE }),
    });
    expect(okPartner.status).toBe(200);
    expect(await okPartner.json()).toEqual({
      day: 1,
      activation: { scheduledFor: PARTNER_DATE, used: false },
    });
    expect(env.notifier.notifyActivation).toHaveBeenLastCalledWith(
      'Сертификат на массаж',
      PARTNER_DATE,
      '2027-01-03',
    );
    expect(formatActivationMessage('Сертификат на массаж', PARTNER_DATE, null)).toContain(
      'назначил ты',
    );
    expect(formatActivationMessage('Сертификат на массаж', PARTNER_DATE, '2027-01-03')).toContain(
      '3 января',
    );
    expect(formatActivationMessage('Сертификат на массаж', '2027-01-04', PARTNER_DATE)).toContain(
      '4 января',
    );

    // Once marked used -> 400
    env.db.markUsed(1, new Date().toISOString());
    const afterUsed = await env.app.request('/api/days/1/activation', {
      method: 'PUT',
      headers: { ...env.authHeader(OWNER_ID), 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: '2027-01-04' }),
    });
    expect(afterUsed.status).toBe(400);
    const partnerAfterUsed = await env.app.request('/api/days/1/activation', {
      method: 'PUT',
      headers: { ...env.authHeader(OWNER_ID), 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: PARTNER_DATE }),
    });
    expect(partnerAfterUsed.status).toBe(400);

    env.db.close();
  });
});

describe('Admin /date command logic', () => {
  it('validates args, opened status, gift type, range, and overwrites partner choice', () => {
    const env = makeTestEnv('2026-12-30T12:00:00+07:00');
    const nowMs = Date.parse('2026-12-30T12:00:00+07:00');
    const run = (rawArgs: string) =>
      applyAdminDate({ rawArgs, content: env.content, db: env.db, nowMs, tzOffset: '+07:00' });

    expect(run('1').ok).toBe(false);
    expect(run('9 2027-01-05').ok).toBe(false);
    expect(run('1 2027-02-29').ok).toBe(false);
    // Unopened day
    expect(run('1 2027-01-05').ok).toBe(false);

    env.db.recordOpening(1, new Date(nowMs).toISOString());
    env.db.recordOpening(6, new Date(nowMs).toISOString());

    // Non-certificate (letter) and out-of-range dates
    expect(run('6 2027-01-05').ok).toBe(false);
    expect(run('1 2026-12-29').ok).toBe(false);
    expect(run('1 2027-03-01').ok).toBe(false);

    // Replaces partner choice cleanly
    env.db.upsertActivation(1, PARTNER_DATE, new Date(nowMs).toISOString());
    const res = run('1 2027-01-05');
    expect(res).toEqual({
      ok: true,
      day: 1,
      title: 'Сертификат на массаж',
      date: '2027-01-05',
      prevDate: PARTNER_DATE,
    });
    expect(env.db.getActivation(1)?.scheduledFor).toBe('2027-01-05');

    // Rejects after certificate is marked used
    env.db.markUsed(1, new Date(nowMs).toISOString());
    expect(run('1 2027-01-06').ok).toBe(false);

    env.db.close();
  });
});

describe('Scheduled certificate reminders', () => {
  it('sends eve and day reminders at 10:00 once, skips partner/used/same-day-late, and resets on reschedule', async () => {
    const env = makeTestEnv('2026-12-26T12:00:00+07:00');
    const sent: ReminderPayload[] = [];
    let shouldSucceed = true;

    const tickAt = async (iso: string) => {
      const nowMs = Date.parse(iso);
      await runSchedulerTick({
        content: env.content,
        db: env.db,
        tzOffset: '+07:00',
        notifyOwnerDoorUnlocked: async () => true,
        notifyActivationReminder: async (payload) => {
          if (!shouldSucceed) return false;
          sent.push(payload);
          return true;
        },
        now: () => nowMs,
      });
    };

    // Day 1 scheduled for 2027-01-01 (tests year boundary -> eve is 2026-12-31)
    env.db.recordOpening(1, '2026-12-25T10:00:00+07:00');
    env.db.upsertActivation(1, '2027-01-01', '2026-12-25T12:00:00+07:00');

    // Day 2 delegated to partner -> must never trigger
    env.db.recordOpening(2, '2026-12-26T10:00:00+07:00');
    env.db.upsertActivation(2, PARTNER_DATE, '2026-12-26T12:00:00+07:00');

    // Day 3 used -> must never trigger
    env.db.recordOpening(3, '2026-12-27T10:00:00+07:00');
    env.db.upsertActivation(3, '2027-01-01', '2026-12-27T12:00:00+07:00');
    env.db.markUsed(3, '2026-12-28T12:00:00+07:00');

    // Before 10:00 on eve -> nothing
    await tickAt('2026-12-31T09:59:59+07:00');
    expect(sent).toHaveLength(0);

    // Failed delivery at 10:00 -> not marked, retries on next tick
    shouldSucceed = false;
    await tickAt('2026-12-31T10:00:00+07:00');
    expect(sent).toHaveLength(0);

    shouldSucceed = true;
    await tickAt('2026-12-31T10:00:30+07:00');
    expect(sent).toEqual([
      { day: 1, title: 'Сертификат на массаж', date: '2027-01-01', kind: 'eve' },
    ]);

    // Idempotent on repeat tick
    await tickAt('2026-12-31T11:00:00+07:00');
    expect(sent).toHaveLength(1);

    // Day X before 10:00 -> still 1; at 10:00 -> sends 'day'
    await tickAt('2027-01-01T09:59:59+07:00');
    expect(sent).toHaveLength(1);
    await tickAt('2027-01-01T10:00:00+07:00');
    expect(sent).toHaveLength(2);
    expect(sent[1]).toEqual({
      day: 1,
      title: 'Сертификат на массаж',
      date: '2027-01-01',
      kind: 'day',
    });

    // Day after -> nothing
    await tickAt('2027-01-02T10:00:00+07:00');
    expect(sent).toHaveLength(2);

    // Reschedule on 2027-01-04 at 15:00 to 2027-01-05: skips same-day eve (after 10:00), fires day reminder on Jan 5
    env.db.upsertActivation(1, '2027-01-05', '2027-01-04T15:00:00+07:00');
    await tickAt('2027-01-04T15:05:00+07:00');
    expect(sent).toHaveLength(2);
    await tickAt('2027-01-05T10:00:00+07:00');
    expect(sent).toHaveLength(3);
    expect(sent[2]).toEqual({
      day: 1,
      title: 'Сертификат на массаж',
      date: '2027-01-05',
      kind: 'day',
    });

    env.db.close();
  });
});

describe('Door unlock notification messages', () => {
  it('formats distinct spoiler-free copy for start, middle, penultimate, finale, and multi-day catch-up', () => {
    expect(formatDoorUnlockedMessage([{ day: 1, date: '2026-12-25' }], 7)).toContain('1 из 7');
    expect(formatDoorUnlockedMessage([{ day: 3, date: '2026-12-27' }], 7)).toContain('день 3 из 7');
    expect(formatDoorUnlockedMessage([{ day: 6, date: '2026-12-30' }], 7)).toContain('один день');
    expect(formatDoorUnlockedMessage([{ day: 7, date: '2026-12-31' }], 7)).toContain('финальная');
    expect(
      formatDoorUnlockedMessage(
        [
          { day: 2, date: '2026-12-26' },
          { day: 3, date: '2026-12-27' },
        ],
        7,
      ),
    ).toContain('день 3 из 7');
    expect(
      formatDoorUnlockedMessage(
        [
          { day: 6, date: '2026-12-30' },
          { day: 7, date: '2026-12-31' },
        ],
        7,
      ),
    ).toContain('финальную');
  });

  it('passes due days to notifyOwnerDoorUnlocked and marks them notified', async () => {
    const env = makeTestEnv('2026-12-25T00:00:05+07:00');
    const batches: number[][] = [];
    await runSchedulerTick({
      content: env.content,
      db: env.db,
      tzOffset: '+07:00',
      notifyOwnerDoorUnlocked: async (days) => {
        batches.push(days.map((d) => d.day));
        return true;
      },
      notifyActivationReminder: async () => true,
      now: () => Date.parse('2026-12-25T00:00:05+07:00'),
    });
    expect(batches).toEqual([[1]]);
    expect(env.db.getNotifiedDays().has(1)).toBe(true);
    env.db.close();
  });
});

describe('Production config safety', () => {
  const baseProdEnv = {
    NODE_ENV: 'production',
    BOT_TOKEN: BOT_TOKEN,
    OWNER_TG_ID: String(OWNER_ID),
    ADMIN_TG_ID: String(ADMIN_ID),
    WEBAPP_URL: 'https://advent.example.com',
  };

  it('refuses to start in production when FAKE_NOW is set', () => {
    expect(() =>
      loadConfig({ ...baseProdEnv, FAKE_NOW: '2026-12-31T00:00:00+07:00' }),
    ).toThrow(/FAKE_NOW/i);
  });

  it('refuses to start in production when DEV_USER_ID is set', () => {
    expect(() =>
      loadConfig({ ...baseProdEnv, DEV_USER_ID: String(OWNER_ID) }),
    ).toThrow(/DEV_USER_ID/i);
  });

  it('loads valid production config cleanly', () => {
    const cfg = loadConfig(baseProdEnv);
    expect(cfg.isProd).toBe(true);
    expect(cfg.fakeNowMs).toBeUndefined();
    expect(cfg.devUserId).toBeUndefined();
  });
});
