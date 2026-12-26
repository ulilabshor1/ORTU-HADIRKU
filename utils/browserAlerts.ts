const BROWSER_ALERT_PREF_KEY = 'hadirku_parent_browser_alerts_v1';

export type BrowserAlertPermission = 'granted' | 'denied' | 'default' | 'unsupported';

export function getBrowserAlertPermission(): BrowserAlertPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export function isBrowserAlertsEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(BROWSER_ALERT_PREF_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setBrowserAlertsEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(BROWSER_ALERT_PREF_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

export async function requestBrowserAlertPermission(): Promise<BrowserAlertPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    if (result === 'granted') {
      setBrowserAlertsEnabled(true);
    }
    return result;
  } catch {
    return Notification.permission;
  }
}

export function sendBrowserAlert(options: {
  title: string;
  body: string;
  tag?: string;
}): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (!isBrowserAlertsEnabled()) return false;
  if (Notification.permission !== 'granted') return false;

  try {
    const notification = new Notification(options.title, {
      body: options.body,
      tag: options.tag || `hadirku-${Date.now()}`,
      icon: '/assets/aistudio/logo_SDN4KRO_5d49e102.png',
      badge: '/assets/aistudio/logo_SDN4KRO_5d49e102.png',
    });
    notification.onclick = () => {
      window.focus();
      notification.close();
    };
    return true;
  } catch {
    return false;
  }
}
