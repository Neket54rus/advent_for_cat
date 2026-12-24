import fs from 'node:fs';
import path from 'node:path';
import { isValidDateString, unlockAtUtcMs } from './time.js';

export interface BaseDayContent {
  day: number;
  date: string;
  guestHidden: boolean;
}

export interface CertificateDayContent extends BaseDayContent {
  type: 'certificate';
  badge: string;
  title: string;
  description: string;
  footer: string;
}

export interface LetterDayContent extends BaseDayContent {
  type: 'letter';
  title: string;
  body: string;
}

export interface TeaserDayContent extends BaseDayContent {
  type: 'teaser';
  title: string;
  description: string;
}

export type DayContent = CertificateDayContent | LetterDayContent | TeaserDayContent;

export type LoadedDay = DayContent & {
  unlockAtMs: number;
  unlockAtIso: string;
};

export interface LoadedContent {
  dateRange: {
    min: string;
    max: string;
  };
  days: LoadedDay[];
  byDay: Map<number, LoadedDay>;
}

function asNonEmptyString(val: unknown, label: string): string {
  if (typeof val !== 'string' || val.trim() === '') {
    throw new Error(`Invalid content: ${label} must be a non-empty string`);
  }
  return val;
}

export function parseContentJson(rawJson: string, tzOffset: string): LoadedContent {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Invalid content JSON: failed to parse');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid content JSON: expected object');
  }
  const obj = parsed as Record<string, unknown>;

  const dateRangeRaw = obj.dateRange as Record<string, unknown> | undefined;
  if (!dateRangeRaw || typeof dateRangeRaw !== 'object') {
    throw new Error('Invalid content JSON: missing dateRange');
  }
  const min = asNonEmptyString(dateRangeRaw.min, 'dateRange.min');
  const max = asNonEmptyString(dateRangeRaw.max, 'dateRange.max');
  if (min !== 'today' && !isValidDateString(min)) {
    throw new Error('Invalid content JSON: dateRange.min must be "today" or YYYY-MM-DD');
  }
  if (!isValidDateString(max)) {
    throw new Error('Invalid content JSON: dateRange.max must be YYYY-MM-DD');
  }

  if (!Array.isArray(obj.days) || obj.days.length !== 7) {
    throw new Error('Invalid content JSON: days must be an array of 7 items');
  }

  const days: LoadedDay[] = [];
  const byDay = new Map<number, LoadedDay>();

  for (const item of obj.days) {
    if (!item || typeof item !== 'object') {
      throw new Error('Invalid content JSON: day entry must be an object');
    }
    const d = item as Record<string, unknown>;
    const dayNum = d.day;
    if (typeof dayNum !== 'number' || !Number.isInteger(dayNum) || dayNum < 1 || dayNum > 7) {
      throw new Error('Invalid content JSON: day must be integer 1..7');
    }
    if (byDay.has(dayNum)) {
      throw new Error(`Invalid content JSON: duplicate day ${dayNum}`);
    }
    const date = asNonEmptyString(d.date, `day ${dayNum}.date`);
    if (!isValidDateString(date)) {
      throw new Error(`Invalid content JSON: day ${dayNum}.date must be YYYY-MM-DD`);
    }
    const guestHidden = Boolean(d.guestHidden);
    const unlockAtMs = unlockAtUtcMs(date, tzOffset);
    const unlockAtIso = new Date(unlockAtMs).toISOString();

    let loaded: LoadedDay;
    if (d.type === 'certificate') {
      loaded = {
        day: dayNum,
        date,
        type: 'certificate',
        badge: asNonEmptyString(d.badge, `day ${dayNum}.badge`),
        title: asNonEmptyString(d.title, `day ${dayNum}.title`),
        description: asNonEmptyString(d.description, `day ${dayNum}.description`),
        footer: asNonEmptyString(d.footer, `day ${dayNum}.footer`),
        guestHidden,
        unlockAtMs,
        unlockAtIso,
      };
    } else if (d.type === 'letter') {
      loaded = {
        day: dayNum,
        date,
        type: 'letter',
        title: asNonEmptyString(d.title, `day ${dayNum}.title`),
        body: asNonEmptyString(d.body, `day ${dayNum}.body`),
        guestHidden,
        unlockAtMs,
        unlockAtIso,
      };
    } else if (d.type === 'teaser') {
      loaded = {
        day: dayNum,
        date,
        type: 'teaser',
        title: asNonEmptyString(d.title, `day ${dayNum}.title`),
        description: asNonEmptyString(d.description, `day ${dayNum}.description`),
        guestHidden,
        unlockAtMs,
        unlockAtIso,
      };
    } else {
      throw new Error(`Invalid content JSON: unsupported type for day ${dayNum}`);
    }

    days.push(loaded);
    byDay.set(dayNum, loaded);
  }

  days.sort((a, b) => a.day - b.day);
  return { dateRange: { min, max }, days, byDay };
}

export function loadContent(opts: {
  dataDir: string;
  contentJsonB64?: string;
  tzOffset: string;
}): LoadedContent {
  const filePath = path.join(opts.dataDir, 'content.json');
  if (fs.existsSync(filePath)) {
    const raw = fs.readFileSync(filePath, 'utf8');
    return parseContentJson(raw, opts.tzOffset);
  }
  if (opts.contentJsonB64) {
    const raw = Buffer.from(opts.contentJsonB64, 'base64').toString('utf8');
    return parseContentJson(raw, opts.tzOffset);
  }
  throw new Error(
    `Content file not found at ${filePath} and CONTENT_JSON_B64 is not set`,
  );
}
