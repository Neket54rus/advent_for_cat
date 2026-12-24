import path from 'node:path';

export interface Config {
  nodeEnv: string;
  isProd: boolean;
  botToken: string;
  ownerTgId: number;
  adminTgId: number;
  webappUrl: string;
  tzOffset: string;
  dataDir: string;
  contentJsonB64?: string;
  port: number;
  fakeNowMs?: number;
  devUserId?: number;
}

function requirePositiveInt(name: string, raw: string | undefined): number {
  if (!raw || !/^\d+$/.test(raw.trim())) {
    throw new Error(`Invalid or missing ${name}: expected positive integer`);
  }
  const n = Number(raw.trim());
  if (!Number.isSafeInteger(n) || n <= 0) {
    throw new Error(`Invalid ${name}: out of safe integer range`);
  }
  return n;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const nodeEnv = (env.NODE_ENV || 'production').trim();
  const isProd = nodeEnv !== 'development' && nodeEnv !== 'test';

  if (isProd) {
    if (env.FAKE_NOW && env.FAKE_NOW.trim() !== '') {
      throw new Error('SECURITY: FAKE_NOW is forbidden in production');
    }
    if (env.DEV_USER_ID && env.DEV_USER_ID.trim() !== '') {
      throw new Error('SECURITY: DEV_USER_ID is forbidden in production');
    }
  }

  const botToken = env.BOT_TOKEN?.trim() || '';
  if (!botToken) {
    throw new Error('Missing required env variable: BOT_TOKEN');
  }

  const ownerTgId = requirePositiveInt('OWNER_TG_ID', env.OWNER_TG_ID);
  const adminTgId = requirePositiveInt('ADMIN_TG_ID', env.ADMIN_TG_ID);

  const webappUrl = env.WEBAPP_URL?.trim() || '';
  if (!webappUrl) {
    throw new Error('Missing required env variable: WEBAPP_URL');
  }
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(webappUrl);
  } catch {
    throw new Error('Invalid WEBAPP_URL: must be a valid URL');
  }
  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    throw new Error('Invalid WEBAPP_URL: protocol must be http or https');
  }

  const tzOffset = (env.TZ_OFFSET || '+07:00').trim();
  if (!/^[+-](?:[01]\d|2[0-3]):[0-5]\d$/.test(tzOffset)) {
    throw new Error('Invalid TZ_OFFSET: expected format ±HH:MM (e.g. +07:00)');
  }

  const dataDir = path.resolve((env.DATA_DIR || '/data').trim());
  const contentJsonB64 = env.CONTENT_JSON_B64?.trim() || undefined;

  const portRaw = (env.PORT || '3000').trim();
  const port = Number(portRaw);
  if (!/^\d+$/.test(portRaw) || port < 1 || port > 65535) {
    throw new Error('Invalid PORT: expected 1..65535');
  }

  let fakeNowMs: number | undefined;
  let devUserId: number | undefined;

  if (!isProd) {
    if (env.FAKE_NOW && env.FAKE_NOW.trim() !== '') {
      const ms = Date.parse(env.FAKE_NOW.trim());
      if (Number.isNaN(ms)) {
        throw new Error('Invalid FAKE_NOW: expected ISO-8601 date string');
      }
      fakeNowMs = ms;
    }
    if (env.DEV_USER_ID && env.DEV_USER_ID.trim() !== '') {
      devUserId = requirePositiveInt('DEV_USER_ID', env.DEV_USER_ID);
    }
  }

  return {
    nodeEnv,
    isProd,
    botToken,
    ownerTgId,
    adminTgId,
    webappUrl,
    tzOffset,
    dataDir,
    contentJsonB64,
    port,
    fakeNowMs,
    devUserId,
  };
}
