const MONTHS_GENITIVE = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
];

export function parseTzOffsetMinutes(tzOffset: string): number {
  const match = /^([+-])(\d{2}):(\d{2})$/.exec(tzOffset);
  if (!match) {
    throw new Error(`Invalid tzOffset: ${tzOffset}`);
  }
  const sign = match[1] === '-' ? -1 : 1;
  return sign * (Number(match[2]) * 60 + Number(match[3]));
}

export function isValidDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function unlockAtUtcMs(dateStr: string, tzOffset: string): number {
  return atLocalTimeUtcMs(dateStr, '00:00', tzOffset);
}

export function atLocalTimeUtcMs(dateStr: string, hhMm: string, tzOffset: string): number {
  if (!isValidDateString(dateStr)) {
    throw new Error(`Invalid date string: ${dateStr}`);
  }
  const ms = Date.parse(`${dateStr}T${hhMm}:00${tzOffset}`);
  if (Number.isNaN(ms)) {
    throw new Error(`Failed to compute timestamp for ${dateStr} ${hhMm} ${tzOffset}`);
  }
  return ms;
}

export function shiftDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function todayInTz(nowMs: number, tzOffset: string): string {
  const offsetMs = parseTzOffsetMinutes(tzOffset) * 60_000;
  const shifted = new Date(nowMs + offsetMs);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDateRu(dateStr: string): string {
  const [, m, d] = dateStr.split('-').map(Number);
  return `${d} ${MONTHS_GENITIVE[m - 1] ?? ''}`;
}
