import { normalizeModuleFromPath } from './analyticsLogic';

const VISITOR_STORAGE_KEY = 'medivision_anon_visitor_id';
const SESSION_STORAGE_KEY = 'medivision_analytics_session_id';

function randomId(prefix: string): string {
  const arr = new Uint8Array(10);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < arr.length; i += 1) arr[i] = Math.floor(Math.random() * 256);
  }
  const hex = Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${prefix}-${hex}`;
}

export function getOrCreateVisitorId(): string {
  try {
    const existing = window.localStorage.getItem(VISITOR_STORAGE_KEY);
    if (existing && existing.length >= 6) return existing;
    const next = randomId('v');
    window.localStorage.setItem(VISITOR_STORAGE_KEY, next);
    return next;
  } catch {
    return randomId('v');
  }
}

export function getOrCreateSessionId(): string {
  try {
    const existing = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (existing && existing.length >= 4) return existing;
    const next = randomId('s');
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, next);
    return next;
  } catch {
    return randomId('s');
  }
}

type TrackableClientEvent =
  | 'page_view'
  | 'homepage_visit'
  | 'login_page_visit'
  | 'dashboard_visit'
  | 'module_visit'
  | 'history_visit'
  | 'doctor_discovery';

let lastTrackedPath = '';
let lastTrackedAt = 0;

export function classifyPathEvent(path: string): TrackableClientEvent {
  if (!path || path === '/') return 'homepage_visit';
  if (path.startsWith('/login')) return 'login_page_visit';
  if (path.startsWith('/dashboard/')) return 'dashboard_visit';
  if (path.startsWith('/modules/history')) return 'history_visit';
  if (path.startsWith('/modules/')) return 'module_visit';
  return 'page_view';
}

export function trackPageView(rawPath: string, token?: string | null): void {
  if (typeof window === 'undefined') return;
  const page = (rawPath || '/').split('?')[0].slice(0, 120);
  const now = Date.now();
  if (page === lastTrackedPath && now - lastTrackedAt < 1200) return;
  lastTrackedPath = page;
  lastTrackedAt = now;

  const eventType = classifyPathEvent(page);
  const module = normalizeModuleFromPath(page);
  const visitorId = getOrCreateVisitorId();
  const sessionId = getOrCreateSessionId();

  fetch('/api/analytics/event', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ eventType, page, module, visitorId, sessionId }),
    keepalive: true,
  }).catch(() => {
    // Non-blocking telemetry: never interrupt user experience on network hiccup
  });
}

export function getAnalyticsVisitorHeaders(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  return {
    'x-visitor-id': getOrCreateVisitorId(),
    'x-session-id': getOrCreateSessionId(),
  };
}
