import fs from 'node:fs';
import path from 'node:path';
import { Hono } from 'hono';
import { verifyInitData } from './auth.js';
import type { Config } from './config.js';
import type { LoadedContent, LoadedDay } from './content.js';
import type { ActivationRecord, AdventDb } from './db.js';
import { RateLimiter } from './rateLimit.js';
import { formatDateRu, isValidDateString, todayInTz } from './time.js';

export type Role = 'owner' | 'admin' | 'guest';
export type DoorState = 'locked' | 'ready' | 'opened';
export const PARTNER_DATE = 'partner';

export interface Notifier {
  notifyOpened(day: number, title: string): void;
  notifyActivation(title: string, date: string, prevDate: string | null): void;
  notifyEarlyAttempt(day: number): void;
}

export interface AppDeps {
  config: Config;
  content: LoadedContent;
  db: AdventDb;
  notifier: Notifier;
  now?: () => number;
  webDistDir?: string;
}

const MAX_BODY_BYTES = 4096;

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ico': 'image/x-icon',
};

export function computeDoorState(
  unlockAtMs: number,
  isOpened: boolean,
  nowMs: number,
): DoorState {
  if (isOpened) return 'opened';
  if (nowMs >= unlockAtMs) return 'ready';
  return 'locked';
}

function serializeDayContent(day: LoadedDay) {
  if (day.type === 'certificate') {
    return {
      type: 'certificate' as const,
      badge: day.badge,
      title: day.title,
      description: day.description,
      footer: day.footer,
    };
  }
  if (day.type === 'letter') {
    return {
      type: 'letter' as const,
      title: day.title,
      body: day.body,
    };
  }
  return {
    type: 'teaser' as const,
    title: day.title,
    description: day.description,
  };
}

function projectDay(
  day: LoadedDay,
  state: DoorState,
  role: Role,
  activation: ActivationRecord | null,
) {
  if (state === 'locked' || (state === 'ready' && role !== 'owner')) {
    return {
      day: day.day,
      state: 'locked' as const,
      unlockAt: day.unlockAtIso,
    };
  }

  if (state === 'ready') {
    return {
      day: day.day,
      state: 'ready' as const,
      unlockAt: day.unlockAtIso,
    };
  }

  if (role === 'owner') {
    return {
      day: day.day,
      state: 'opened' as const,
      unlockAt: day.unlockAtIso,
      content: serializeDayContent(day),
      activation: activation
        ? { scheduledFor: activation.scheduledFor, used: activation.used }
        : null,
    };
  }

  if (day.guestHidden) {
    return {
      day: day.day,
      state: 'opened' as const,
      unlockAt: day.unlockAtIso,
      hidden: true as const,
    };
  }

  return {
    day: day.day,
    state: 'opened' as const,
    unlockAt: day.unlockAtIso,
    content: serializeDayContent(day),
  };
}

function parseDayParam(raw: string): number | null {
  if (!/^[1-7]$/.test(raw)) return null;
  return Number(raw);
}

function getClientIp(headers: Headers): string {
  const fwd = headers.get('x-forwarded-for');
  if (fwd) {
    const first = fwd.split(',')[0]?.trim();
    if (first) return first;
  }
  return headers.get('x-real-ip')?.trim() || 'unknown';
}

export function createApp(deps: AppDeps) {
  const { config, content, db, notifier } = deps;
  const getNow = deps.now ?? (() => config.fakeNowMs ?? Date.now());
  const userLimiter = new RateLimiter(60, 60_000);
  const ipLimiter = new RateLimiter(30, 60_000);

  const app = new Hono<{ Variables: { userId: number; role: Role } }>();

  app.use('*', async (c, next) => {
    await next();
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Referrer-Policy', 'no-referrer');
    c.header(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' https://telegram.org; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'",
    );
  });

  app.get('/healthz', (c) => {
    c.header('Cache-Control', 'no-store');
    return c.json({ ok: true });
  });

  app.use('/api/*', async (c, next) => {
    c.header('Cache-Control', 'no-store');

    const contentLength = Number(c.req.header('content-length') || '0');
    if (contentLength > MAX_BODY_BYTES) {
      return c.json({ error: 'payload_too_large' }, 413);
    }

    const nowMs = getNow();
    const authHeader = c.req.header('authorization') || '';
    let userId: number | null = null;

    if (authHeader.startsWith('tma ')) {
      const verified = verifyInitData(authHeader.slice(4), config.botToken, nowMs);
      if (verified) userId = verified.userId;
    } else if (!config.isProd && config.devUserId && !authHeader) {
      userId = config.devUserId;
    }

    if (userId === null) {
      const ip = getClientIp(c.req.raw.headers);
      if (!ipLimiter.allow(ip, nowMs)) {
        return c.json({ error: 'too_many_requests' }, 429);
      }
      return c.json({ error: 'unauthorized' }, 401);
    }

    if (!userLimiter.allow(String(userId), nowMs)) {
      return c.json({ error: 'too_many_requests' }, 429);
    }

    const role: Role =
      userId === config.ownerTgId
        ? 'owner'
        : userId === config.adminTgId
          ? 'admin'
          : 'guest';

    c.set('userId', userId);
    c.set('role', role);
    await next();
  });

  app.get('/api/state', (c) => {
    const nowMs = getNow();
    const role = c.get('role');
    const openings = db.getOpenings();
    const activations = role === 'owner' ? db.getActivations() : new Map<number, ActivationRecord>();

    const days = content.days.map((day) => {
      const state = computeDoorState(day.unlockAtMs, openings.has(day.day), nowMs);
      return projectDay(day, state, role, activations.get(day.day) ?? null);
    });

    if (role === 'owner') {
      const today = todayInTz(nowMs, config.tzOffset);
      const minDate =
        content.dateRange.min === 'today'
          ? today
          : content.dateRange.min > today
            ? content.dateRange.min
            : today;
      return c.json({
        serverNow: nowMs,
        role,
        dateRange: { min: minDate, max: content.dateRange.max },
        days,
      });
    }

    return c.json({
      serverNow: nowMs,
      role,
      days,
    });
  });

  app.post('/api/days/:day/open', (c) => {
    const dayNum = parseDayParam(c.req.param('day'));
    if (!dayNum) return c.json({ error: 'invalid_day' }, 400);

    const role = c.get('role');
    if (role !== 'owner') {
      return c.json({ error: 'forbidden' }, 403);
    }

    const day = content.byDay.get(dayNum);
    if (!day) return c.json({ error: 'not_found' }, 404);

    const nowMs = getNow();
    const alreadyOpened = db.isOpened(dayNum);
    const state = computeDoorState(day.unlockAtMs, alreadyOpened, nowMs);

    if (state === 'locked') {
      notifier.notifyEarlyAttempt(dayNum);
      return c.json({ error: 'forbidden' }, 403);
    }

    if (state === 'ready') {
      const inserted = db.recordOpening(dayNum, new Date(nowMs).toISOString());
      if (inserted) {
        notifier.notifyOpened(dayNum, day.title);
      }
    }

    const activation = db.getActivation(dayNum);
    return c.json(projectDay(day, 'opened', 'owner', activation));
  });

  app.put('/api/days/:day/activation', async (c) => {
    const dayNum = parseDayParam(c.req.param('day'));
    if (!dayNum) return c.json({ error: 'invalid_day' }, 400);

    const role = c.get('role');
    if (role !== 'owner') {
      return c.json({ error: 'forbidden' }, 403);
    }

    const day = content.byDay.get(dayNum);
    if (!day) return c.json({ error: 'not_found' }, 404);

    // Check opened BEFORE type so unopened days never leak their type
    if (!db.isOpened(dayNum)) {
      return c.json({ error: 'forbidden' }, 403);
    }

    if (day.type !== 'certificate') {
      return c.json({ error: 'invalid_request' }, 400);
    }

    const existing = db.getActivation(dayNum);
    if (existing?.used) {
      return c.json({ error: 'already_used' }, 400);
    }

    const rawText = await c.req.text();
    if (Buffer.byteLength(rawText, 'utf8') > MAX_BODY_BYTES) {
      return c.json({ error: 'payload_too_large' }, 413);
    }

    let body: unknown;
    try {
      body = JSON.parse(rawText);
    } catch {
      return c.json({ error: 'invalid_json' }, 400);
    }

    const date = (body as { date?: unknown } | null)?.date;
    if (typeof date !== 'string') {
      return c.json({ error: 'invalid_date' }, 400);
    }

    const nowMs = getNow();
    if (date !== PARTNER_DATE) {
      if (!isValidDateString(date)) {
        return c.json({ error: 'invalid_date' }, 400);
      }

      const today = todayInTz(nowMs, config.tzOffset);
      const effectiveMin =
        content.dateRange.min === 'today'
          ? today
          : content.dateRange.min > today
            ? content.dateRange.min
            : today;

      if (date < effectiveMin || date > content.dateRange.max) {
        return c.json({ error: 'date_out_of_range' }, 400);
      }
    }

    const { prevDate } = db.upsertActivation(dayNum, date, new Date(nowMs).toISOString());
    notifier.notifyActivation(day.title, date, prevDate);

    return c.json({
      day: dayNum,
      activation: {
        scheduledFor: date,
        used: false,
      },
    });
  });

  app.all('/api/*', (c) => {
    return c.json({ error: 'not_found' }, 404);
  });

  const webDistDir = deps.webDistDir ? path.resolve(deps.webDistDir) : undefined;
  if (webDistDir && fs.existsSync(webDistDir)) {
    const indexPath = path.join(webDistDir, 'index.html');

    app.get('*', (c) => {
      const reqPath = c.req.path === '/' ? '/index.html' : c.req.path;
      const safeRel = reqPath.replace(/^\/+/, '');
      const candidate = path.resolve(webDistDir, safeRel);

      let fileToServe: string | null = null;
      if (
        candidate.startsWith(webDistDir + path.sep) &&
        fs.existsSync(candidate) &&
        fs.statSync(candidate).isFile()
      ) {
        fileToServe = candidate;
      } else if (!path.extname(safeRel) && fs.existsSync(indexPath)) {
        fileToServe = indexPath;
      }

      if (!fileToServe) {
        return c.json({ error: 'not_found' }, 404);
      }

      const ext = path.extname(fileToServe).toLowerCase();
      const mime = MIME_TYPES[ext] || 'application/octet-stream';
      const isHashedAsset = fileToServe.includes(`${path.sep}assets${path.sep}`);
      c.header(
        'Cache-Control',
        isHashedAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
      );
      c.header('Content-Type', mime);
      const data = fs.readFileSync(fileToServe);
      return c.body(data);
    });
  } else {
    app.all('*', (c) => c.json({ error: 'not_found' }, 404));
  }

  return app;
}

export function formatActivationMessage(
  title: string,
  date: string,
  prevDate: string | null,
): string {
  if (date === PARTNER_DATE) {
    if (prevDate && prevDate !== PARTNER_DATE) {
      return `✨ «${title}» — просит, чтобы дату назначил ты (было: ${formatDateRu(prevDate)})`;
    }
    return `✨ «${title}» — просит, чтобы дату назначил ты`;
  }

  const formatted = formatDateRu(date);
  if (prevDate === PARTNER_DATE) {
    return `📅 «${title}» — запланировано на ${formatted} (раньше просила назначить тебя)`;
  }
  if (prevDate && prevDate !== date) {
    return `📅 «${title}» — запланировано на ${formatted} (было: ${formatDateRu(prevDate)})`;
  }
  return `📅 «${title}» — запланировано на ${formatted}`;
}
