export type AnalyticsRangeKey = 'today' | '7d' | '30d' | '90d' | 'custom';

export type DeviceCategory = 'desktop' | 'tablet' | 'mobile' | 'unknown';

export type AnalyticsEventType =
  | 'page_view'
  | 'homepage_visit'
  | 'login_page_visit'
  | 'patient_registered'
  | 'professional_registered'
  | 'login_success'
  | 'login_failed'
  | 'logout'
  | 'dashboard_visit'
  | 'module_visit'
  | 'risk_assessment_run'
  | 'assistant_query'
  | 'medicine_search'
  | 'medicine_save'
  | 'fitness_generate'
  | 'fitness_save'
  | 'nutrition_generate'
  | 'nutrition_save'
  | 'preventive_generate'
  | 'preventive_save'
  | 'history_visit'
  | 'profile_update'
  | 'doctor_discovery'
  | 'consultation_request'
  | 'consultation_accept'
  | 'consultation_decline'
  | 'consultation_close'
  | 'consultation_message';

export interface AnalyticsEventRecord {
  id: string;
  timestamp: string;
  eventType: AnalyticsEventType;
  module: string;
  page?: string;
  userRole: 'ADMIN' | 'HEALTHCARE_PROFESSIONAL' | 'USER' | 'ANONYMOUS';
  userUid?: string;
  visitorHash: string;
  sessionId: string;
  deviceCategory: DeviceCategory;
  countryCode?: string;
  status: 'success' | 'failure';
}

export interface AnalyticsFilterOptions {
  range: AnalyticsRangeKey;
  start?: string;
  end?: string;
  role?: string;
  module?: string;
  nowMs?: number;
}

export interface DateWindow {
  range: AnalyticsRangeKey;
  startMs: number;
  endMs: number;
  startIso: string;
  endIso: string;
}

export function classifyDeviceCategory(userAgent?: string | null): DeviceCategory {
  if (!userAgent || typeof userAgent !== 'string') return 'unknown';
  const ua = userAgent.toLowerCase();
  if (/(ipad|tablet|playbook|silk)|(android(?!.*mobile))/i.test(ua)) return 'tablet';
  if (/(mobi|iphone|ipod|android|blackberry|opera mini|iemobile)/i.test(ua)) return 'mobile';
  if (/(windows|macintosh|linux|cros|x11)/i.test(ua)) return 'desktop';
  return 'unknown';
}

export function resolveDateWindow(options: AnalyticsFilterOptions): DateWindow {
  const nowMs = options.nowMs ?? Date.now();
  const now = new Date(nowMs);
  const endOfTodayMs = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
    23,
    59,
    59,
    999,
  );
  const startOfTodayMs = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
    0,
    0,
    0,
    0,
  );

  if (options.range === 'custom' && options.start && options.end) {
    const parsedStart = Date.parse(`${options.start}T00:00:00.000Z`);
    const parsedEnd = Date.parse(`${options.end}T23:59:59.999Z`);
    if (Number.isFinite(parsedStart) && Number.isFinite(parsedEnd) && parsedStart <= parsedEnd) {
      return {
        range: 'custom',
        startMs: parsedStart,
        endMs: parsedEnd,
        startIso: new Date(parsedStart).toISOString(),
        endIso: new Date(parsedEnd).toISOString(),
      };
    }
  }

  let startMs = startOfTodayMs;
  if (options.range === 'today') {
    startMs = startOfTodayMs;
  } else if (options.range === '7d') {
    startMs = startOfTodayMs - 6 * 86_400_000;
  } else if (options.range === '30d') {
    startMs = startOfTodayMs - 29 * 86_400_000;
  } else if (options.range === '90d') {
    startMs = startOfTodayMs - 89 * 86_400_000;
  }

  return {
    range: options.range === 'custom' ? '30d' : options.range,
    startMs,
    endMs: Math.max(nowMs, endOfTodayMs),
    startIso: new Date(startMs).toISOString(),
    endIso: new Date(Math.max(nowMs, endOfTodayMs)).toISOString(),
  };
}

export function normalizeModuleFromPath(pagePath: string): string {
  if (!pagePath || pagePath === '/') return 'Homepage';
  if (pagePath.startsWith('/login')) return 'Authentication';
  if (pagePath.startsWith('/dashboard/admin')) return 'Admin Console';
  if (pagePath.startsWith('/dashboard/professional')) return 'Professional Dashboard';
  if (pagePath.startsWith('/dashboard/user')) return 'Patient Dashboard';
  if (pagePath.startsWith('/modules/risk')) return 'Health Risk Assessments';
  if (pagePath.startsWith('/modules/assistant')) return 'Clinical Reference Assistant';
  if (pagePath.startsWith('/modules/fitness')) return 'Personalized Fitness';
  if (pagePath.startsWith('/modules/nutrition')) return 'Personalized Nutrition';
  if (pagePath.startsWith('/modules/preventive')) return 'Preventive Healthcare';
  if (pagePath.startsWith('/modules/anatomy')) return '3D Anatomy';
  if (pagePath.startsWith('/modules/chat')) return 'Consultations & Chat';
  if (pagePath.startsWith('/modules/history')) return 'Health History';
  if (pagePath.startsWith('/modules/profile')) return 'Profile';
  if (pagePath.startsWith('/modules/analytics')) return 'Analytics';
  return 'Other';
}

export interface AggregatedAnalyticsResult {
  window: DateWindow;
  traffic: {
    totalVisits: number;
    uniqueVisitors: number;
    registeredUsers: number;
    activeUsers: number;
    dau: number;
    wau: number;
    mau: number;
    newRegistrations: number;
    returningVisitors: number;
    anonymousVisitors: number;
    loginSuccessCount: number;
    loginFailedCount: number;
    sessionCount: number;
    avgSessionDurationSeconds: number | null;
    pageViews: number;
  };
  roleBreakdown: { role: string; count: number; uniqueUsers: number }[];
  deviceBreakdown: { device: string; count: number }[];
  geoBreakdown: { countryCode: string; count: number }[];
  dailyTrends: {
    date: string;
    visits: number;
    uniqueVisitors: number;
    pageViews: number;
    registrations: number;
    logins: number;
  }[];
  topPages: { page: string; views: number; uniqueVisitors: number }[];
  moduleRanking: {
    module: string;
    events: number;
    uniqueUsers: number;
    byRole: Record<string, number>;
  }[];
  featureUsage: {
    eventType: string;
    module: string;
    count: number;
    uniqueVisitors: number;
    uniqueUsers: number;
  }[];
  mostUsedModule: string | null;
  leastUsedModule: string | null;
  retention: {
    returningRatePct: number | null;
    multiDayActiveUsers: number;
    measurable: boolean;
  };
}

export const ALL_TRACKED_MODULES = [
  'Health Risk Assessments',
  'Clinical Reference Assistant',
  'Personalized Fitness',
  'Personalized Nutrition',
  'Preventive Healthcare',
  '3D Anatomy',
  'Consultations & Chat',
  'Health History',
  'Profile',
];

export function aggregateAnalyticsEvents(
  allEvents: AnalyticsEventRecord[],
  options: AnalyticsFilterOptions & { totalRegisteredUsers: number },
): AggregatedAnalyticsResult {
  const nowMs = options.nowMs ?? Date.now();
  const window = resolveDateWindow({ ...options, nowMs });
  const roleFilter = (options.role ?? '').trim().toUpperCase();
  const moduleFilter = (options.module ?? '').trim();

  // Compute global visitor history prior to window for returning visitor count
  const visitorsSeenBeforeWindow = new Set<string>();
  for (const ev of allEvents) {
    const t = Date.parse(ev.timestamp);
    if (Number.isFinite(t) && t < window.startMs) {
      visitorsSeenBeforeWindow.add(ev.visitorHash);
    }
  }

  // Map visitorHash -> userUid when a visitor authenticated so pre-login & post-login events don't double-count DAU/WAU/MAU
  const visitorToUid = new Map<string, string>();
  for (const ev of allEvents) {
    if (ev.visitorHash && ev.userUid) {
      visitorToUid.set(ev.visitorHash, ev.userUid);
    }
  }

  // Rolling DAU / WAU / MAU from all events (ignores custom window so KPI stays accurate)
  const dauSet = new Set<string>();
  const wauSet = new Set<string>();
  const mauSet = new Set<string>();
  const dayMs = 86_400_000;
  for (const ev of allEvents) {
    const t = Date.parse(ev.timestamp);
    if (!Number.isFinite(t)) continue;
    const actorKey = ev.userUid || visitorToUid.get(ev.visitorHash) || ev.visitorHash;
    if (t >= nowMs - dayMs) dauSet.add(actorKey);
    if (t >= nowMs - 7 * dayMs) wauSet.add(actorKey);
    if (t >= nowMs - 30 * dayMs) mauSet.add(actorKey);
  }

  // Filter events for the requested window + optional role/module filters
  const filtered = allEvents.filter((ev) => {
    const t = Date.parse(ev.timestamp);
    if (!Number.isFinite(t) || t < window.startMs || t > window.endMs) return false;
    if (roleFilter && roleFilter !== 'ALL' && ev.userRole !== roleFilter) return false;
    if (moduleFilter && moduleFilter !== 'ALL' && ev.module !== moduleFilter) return false;
    return true;
  });

  const uniqueVisitorsSet = new Set<string>();
  const anonVisitorsSet = new Set<string>();
  const activeAuthUsersSet = new Set<string>();
  const sessionBounds = new Map<string, { min: number; max: number; events: number }>();
  const visitorDays = new Map<string, Set<string>>();

  const pageStats = new Map<string, { views: number; visitors: Set<string> }>();
  const moduleStats = new Map<
    string,
    { events: number; users: Set<string>; byRole: Record<string, number> }
  >();
  const featureStats = new Map<
    string,
    { eventType: string; module: string; count: number; visitors: Set<string>; users: Set<string> }
  >();
  const roleStats = new Map<string, { count: number; users: Set<string> }>();
  const deviceCounts = new Map<string, number>();
  const geoCounts = new Map<string, number>();
  const dailyMap = new Map<
    string,
    { visits: number; visitors: Set<string>; pageViews: number; registrations: number; logins: number }
  >();

  let pageViews = 0;
  let totalVisits = 0;
  let newRegistrations = 0;
  let loginSuccessCount = 0;
  let loginFailedCount = 0;

  for (const ev of filtered) {
    const t = Date.parse(ev.timestamp);
    const dayKey = ev.timestamp.slice(0, 10);
    uniqueVisitorsSet.add(ev.visitorHash);

    if (ev.userUid) {
      activeAuthUsersSet.add(ev.userUid);
    } else {
      anonVisitorsSet.add(ev.visitorHash);
    }

    const vDays = visitorDays.get(ev.visitorHash) ?? new Set<string>();
    vDays.add(dayKey);
    visitorDays.set(ev.visitorHash, vDays);

    const sBound = sessionBounds.get(ev.sessionId);
    if (!sBound) {
      sessionBounds.set(ev.sessionId, { min: t, max: t, events: 1 });
    } else {
      sBound.min = Math.min(sBound.min, t);
      sBound.max = Math.max(sBound.max, t);
      sBound.events += 1;
    }

    // Role stats
    const rEntry = roleStats.get(ev.userRole) ?? { count: 0, users: new Set<string>() };
    rEntry.count += 1;
    if (ev.userUid) rEntry.users.add(ev.userUid);
    else rEntry.users.add(ev.visitorHash);
    roleStats.set(ev.userRole, rEntry);

    // Device & Geo
    deviceCounts.set(ev.deviceCategory, (deviceCounts.get(ev.deviceCategory) ?? 0) + 1);
    if (ev.countryCode && ev.countryCode.length === 2) {
      const cc = ev.countryCode.toUpperCase();
      geoCounts.set(cc, (geoCounts.get(cc) ?? 0) + 1);
    }

    // Daily trends
    const dEntry = dailyMap.get(dayKey) ?? {
      visits: 0,
      visitors: new Set<string>(),
      pageViews: 0,
      registrations: 0,
      logins: 0,
    };
    dEntry.visitors.add(ev.visitorHash);

    const isPageEvent =
      ev.eventType === 'page_view' ||
      ev.eventType === 'homepage_visit' ||
      ev.eventType === 'login_page_visit' ||
      ev.eventType === 'dashboard_visit' ||
      ev.eventType === 'module_visit' ||
      ev.eventType === 'history_visit';

    if (isPageEvent) {
      pageViews += 1;
      dEntry.pageViews += 1;
      const pageKey = ev.page || '/';
      const pEntry = pageStats.get(pageKey) ?? { views: 0, visitors: new Set<string>() };
      pEntry.views += 1;
      pEntry.visitors.add(ev.visitorHash);
      pageStats.set(pageKey, pEntry);
    }

    if (ev.eventType === 'homepage_visit' || ev.eventType === 'dashboard_visit' || ev.eventType === 'login_page_visit') {
      totalVisits += 1;
      dEntry.visits += 1;
    }

    if (ev.eventType === 'patient_registered' || ev.eventType === 'professional_registered') {
      newRegistrations += 1;
      dEntry.registrations += 1;
    }
    if (ev.eventType === 'login_success' && ev.status === 'success') {
      loginSuccessCount += 1;
      dEntry.logins += 1;
    }
    if (ev.eventType === 'login_failed' || (ev.eventType === 'login_success' && ev.status === 'failure')) {
      loginFailedCount += 1;
    }

    dailyMap.set(dayKey, dEntry);

    // Module ranking
    const mEntry = moduleStats.get(ev.module) ?? { events: 0, users: new Set<string>(), byRole: {} };
    mEntry.events += 1;
    mEntry.users.add(ev.userUid || ev.visitorHash);
    mEntry.byRole[ev.userRole] = (mEntry.byRole[ev.userRole] ?? 0) + 1;
    moduleStats.set(ev.module, mEntry);

    // Feature usage
    const fKey = `${ev.module}::${ev.eventType}`;
    const fEntry = featureStats.get(fKey) ?? {
      eventType: ev.eventType,
      module: ev.module,
      count: 0,
      visitors: new Set<string>(),
      users: new Set<string>(),
    };
    fEntry.count += 1;
    fEntry.visitors.add(ev.visitorHash);
    if (ev.userUid) fEntry.users.add(ev.userUid);
    featureStats.set(fKey, fEntry);
  }

  // Average session duration only when sessions contain >=2 events spaced realistically (>0s and <=4h)
  const measuredDurations: number[] = [];
  for (const s of sessionBounds.values()) {
    const durSec = Math.round((s.max - s.min) / 1000);
    if (s.events >= 2 && durSec > 0 && durSec <= 14_400) {
      measuredDurations.push(durSec);
    }
  }
  const avgSessionDurationSeconds =
    measuredDurations.length > 0
      ? Math.round(measuredDurations.reduce((a, b) => a + b, 0) / measuredDurations.length)
      : null;

  let returningVisitors = 0;
  let multiDayActiveUsers = 0;
  for (const v of uniqueVisitorsSet) {
    const days = visitorDays.get(v)?.size ?? 0;
    if (days >= 2) multiDayActiveUsers += 1;
    if (visitorsSeenBeforeWindow.has(v) || days >= 2) {
      returningVisitors += 1;
    }
  }

  const moduleRanking = Array.from(moduleStats.entries())
    .map(([module, s]) => ({
      module,
      events: s.events,
      uniqueUsers: s.users.size,
      byRole: s.byRole,
    }))
    .sort((a, b) => b.events - a.events);

  const trackedUsage = ALL_TRACKED_MODULES.map((m) => moduleStats.get(m)?.events ?? 0);
  const hasAnyModuleUse = trackedUsage.some((n) => n > 0);
  const rankedCore = ALL_TRACKED_MODULES.map((m) => ({
    module: m,
    events: moduleStats.get(m)?.events ?? 0,
  })).sort((a, b) => b.events - a.events);

  const totalVisitorsCount = uniqueVisitorsSet.size;

  return {
    window,
    traffic: {
      totalVisits: Math.max(totalVisits, sessionBounds.size),
      uniqueVisitors: totalVisitorsCount,
      registeredUsers: options.totalRegisteredUsers,
      activeUsers: activeAuthUsersSet.size,
      dau: dauSet.size,
      wau: wauSet.size,
      mau: mauSet.size,
      newRegistrations,
      returningVisitors,
      anonymousVisitors: anonVisitorsSet.size,
      loginSuccessCount,
      loginFailedCount,
      sessionCount: sessionBounds.size,
      avgSessionDurationSeconds,
      pageViews,
    },
    roleBreakdown: Array.from(roleStats.entries())
      .map(([role, s]) => ({ role, count: s.count, uniqueUsers: s.users.size }))
      .sort((a, b) => b.count - a.count),
    deviceBreakdown: Array.from(deviceCounts.entries())
      .map(([device, count]) => ({ device, count }))
      .sort((a, b) => b.count - a.count),
    geoBreakdown: Array.from(geoCounts.entries())
      .map(([countryCode, count]) => ({ countryCode, count }))
      .sort((a, b) => b.count - a.count),
    dailyTrends: Array.from(dailyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, d]) => ({
        date,
        visits: Math.max(d.visits, d.pageViews > 0 ? 1 : 0),
        uniqueVisitors: d.visitors.size,
        pageViews: d.pageViews,
        registrations: d.registrations,
        logins: d.logins,
      })),
    topPages: Array.from(pageStats.entries())
      .map(([page, s]) => ({ page, views: s.views, uniqueVisitors: s.visitors.size }))
      .sort((a, b) => b.views - a.views)
      .slice(0, 15),
    moduleRanking,
    featureUsage: Array.from(featureStats.values())
      .map((f) => ({
        eventType: f.eventType,
        module: f.module,
        count: f.count,
        uniqueVisitors: f.visitors.size,
        uniqueUsers: f.users.size,
      }))
      .sort((a, b) => b.count - a.count),
    mostUsedModule: hasAnyModuleUse ? rankedCore[0].module : null,
    leastUsedModule: hasAnyModuleUse ? rankedCore[rankedCore.length - 1].module : null,
    retention: {
      returningRatePct:
        totalVisitorsCount > 0 ? Math.round((returningVisitors / totalVisitorsCount) * 100) : null,
      multiDayActiveUsers,
      measurable: totalVisitorsCount > 0 && allEvents.length >= 2,
    },
  };
}
