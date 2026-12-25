import { getInitData } from './tg';

export type Role = 'owner' | 'admin' | 'guest';
export const PARTNER_DATE = 'partner';

export interface CertificateContent {
  type: 'certificate';
  badge: string;
  title: string;
  description: string;
  footer: string;
}

export interface LetterContent {
  type: 'letter';
  title: string;
  body: string;
}

export interface TeaserContent {
  type: 'teaser';
  title: string;
  description: string;
}

export type DayContent = CertificateContent | LetterContent | TeaserContent;

export interface ActivationInfo {
  scheduledFor: string | null;
  used: boolean;
}

export interface LockedOrReadyDay {
  day: number;
  state: 'locked' | 'ready';
  unlockAt: string;
}

export interface OpenedDay {
  day: number;
  state: 'opened';
  unlockAt: string;
  content?: DayContent;
  hidden?: true;
  activation?: ActivationInfo | null;
}

export type DayItem = LockedOrReadyDay | OpenedDay;

export interface StateResponse {
  serverNow: number;
  role: Role;
  dateRange?: {
    min: string;
    max: string;
  };
  days: DayItem[];
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
  ) {
    super(code);
  }
}

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  const initData = getInitData();
  if (initData) {
    headers.set('Authorization', `tma ${initData}`);
  }
  if (init?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...init,
    headers,
    cache: 'no-store',
  });

  if (!res.ok) {
    let code = 'request_failed';
    try {
      const json = (await res.json()) as { error?: string };
      if (json.error) code = json.error;
    } catch {
      // ignore non-json error body
    }
    throw new ApiError(res.status, code);
  }

  return (await res.json()) as T;
}

export function fetchState(): Promise<StateResponse> {
  return apiRequest<StateResponse>('/api/state');
}

export function openDay(day: number): Promise<OpenedDay> {
  return apiRequest<OpenedDay>(`/api/days/${day}/open`, { method: 'POST' });
}

export function saveActivation(
  day: number,
  date: string,
): Promise<{ day: number; activation: ActivationInfo }> {
  return apiRequest<{ day: number; activation: ActivationInfo }>(
    `/api/days/${day}/activation`,
    {
      method: 'PUT',
      body: JSON.stringify({ date }),
    },
  );
}
