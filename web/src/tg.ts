interface TelegramWebApp {
  initData?: string;
  ready: () => void;
  expand: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  disableVerticalSwipes?: () => void;
  BackButton?: {
    show: () => void;
    hide: () => void;
    onClick: (cb: () => void) => void;
    offClick: (cb: () => void) => void;
  };
  HapticFeedback?: {
    impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
    notificationOccurred: (type: 'error' | 'success' | 'warning') => void;
    selectionChanged: () => void;
  };
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

export function getWebApp(): TelegramWebApp | undefined {
  return window.Telegram?.WebApp;
}

export function getInitData(): string {
  return getWebApp()?.initData ?? '';
}

export function isInsideTelegram(): boolean {
  return Boolean(getWebApp()?.initData);
}

export function initTelegram(): void {
  const wa = getWebApp();
  if (!wa) return;
  try {
    wa.ready();
    wa.expand();
    wa.setHeaderColor?.('#3A0D1F');
    wa.setBackgroundColor?.('#3A0D1F');
    wa.disableVerticalSwipes?.();
  } catch {
    // Ignore unsupported WebApp methods on older clients
  }
}

export function hapticImpact(style: 'light' | 'medium' | 'heavy' = 'medium'): void {
  try {
    getWebApp()?.HapticFeedback?.impactOccurred(style);
  } catch {
    // noop
  }
}

export function hapticNotification(type: 'error' | 'success' | 'warning'): void {
  try {
    getWebApp()?.HapticFeedback?.notificationOccurred(type);
  } catch {
    // noop
  }
}

export function hapticSelection(): void {
  try {
    getWebApp()?.HapticFeedback?.selectionChanged();
  } catch {
    // noop
  }
}
