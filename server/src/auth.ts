import crypto from 'node:crypto';

export interface VerifiedInitData {
  userId: number;
}

const MAX_INIT_DATA_LEN = 4096;
const MAX_AUTH_AGE_SEC = 24 * 60 * 60;
const MAX_FUTURE_SKEW_SEC = 5 * 60;

export function verifyInitData(
  initData: string,
  botToken: string,
  nowMs: number,
): VerifiedInitData | null {
  if (!initData || initData.length > MAX_INIT_DATA_LEN) {
    return null;
  }

  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash || !/^[0-9a-f]{64}$/i.test(hash)) {
    return null;
  }

  const authDateRaw = params.get('auth_date');
  if (!authDateRaw || !/^\d+$/.test(authDateRaw)) {
    return null;
  }
  const authDateSec = Number(authDateRaw);
  const nowSec = Math.floor(nowMs / 1000);
  if (nowSec - authDateSec > MAX_AUTH_AGE_SEC || authDateSec - nowSec > MAX_FUTURE_SKEW_SEC) {
    return null;
  }

  const pairs: string[] = [];
  for (const [k, v] of params.entries()) {
    if (k === 'hash') continue;
    pairs.push(`${k}=${v}`);
  }
  pairs.sort();
  const dataCheckString = pairs.join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const computed = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest();
  const provided = Buffer.from(hash, 'hex');

  if (computed.length !== provided.length || !crypto.timingSafeEqual(computed, provided)) {
    return null;
  }

  const userRaw = params.get('user');
  if (!userRaw) return null;

  let userObj: unknown;
  try {
    userObj = JSON.parse(userRaw);
  } catch {
    return null;
  }

  const userId = (userObj as { id?: unknown } | null)?.id;
  if (typeof userId !== 'number' || !Number.isSafeInteger(userId) || userId <= 0) {
    return null;
  }

  return { userId };
}
