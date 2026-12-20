import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Download,
  ExternalLink,
  Globe2,
  Lock,
  Radio,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { WorldHealthMap, type WorldMapPoint } from '../../components/WorldHealthMap';

interface AnalyticsModuleProps {
  onNavigate?: (path: string) => void;
}

type AdminAnalyticsTab = 'traffic' | 'modules' | 'global';
type RangeOption = 'today' | '7d' | '30d' | '90d' | 'custom';

interface RecentFeedEvent {
  id: string;
  timestamp: string;
  eventType: string;
  module: string;
  page?: string;
  userRole: string;
  deviceCategory: string;
  status: 'success' | 'failure';
}

interface PlatformAggregated {
  window: { range: string; startIso: string; endIso: string };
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
  moduleRanking: { module: string; events: number; uniqueUsers: number; byRole: Record<string, number> }[];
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

interface AnalyticsResponse {
  scope: 'platform' | 'assigned_patients';
  summary: Record<string, number>;
  roleCounts?: Record<string, number>;
  riskBandCounts: { low: number; moderate: number; elevated: number };
  assessmentByCategory: { category: string; count: number }[];
  consultationByStatus: { requested: number; accepted: number; declined: number; closed: number };
  platform?: PlatformAggregated;
  recentEvents?: RecentFeedEvent[];
  updatedAt: string;
}

interface ModuleDrilldownData {
  module: string;
  totalEvents: number;
  uniqueUsers: number;
  byRole: Record<string, number>;
  dailyTrends: { date: string; uniqueVisitors: number; pageViews: number }[];
  features: { eventType: string; count: number; uniqueUsers: number; uniqueVisitors: number }[];
  recentEvents: RecentFeedEvent[];
}

interface GlobalIndicatorSeries {
  indicatorId: string;
  indicatorName: string;
  category: string;
  unit: string;
  source: string;
  sourceUrl: string;
  lastUpdated: string;
  retrievedAt: string;
  latestYear: string;
  coverage: string;
  methodNotes: string;
  status: 'live' | 'cached' | 'unavailable';
  error?: string;
  points: WorldMapPoint[];
}

interface GlobalIndicatorCatalogItem {
  id: string;
  provider: 'World Bank' | 'WHO GHO';
  label: string;
  shortLabel: string;
  category: string;
  unit: string;
}

interface GlobalIntelligenceResponse {
  servedFrom: 'live' | 'cache' | 'stale_cache' | 'unavailable';
  catalog: GlobalIndicatorCatalogItem[];
  data: {
    fetchedAt: string;
    indicators: GlobalIndicatorSeries[];
    regionalIndicators: GlobalIndicatorSeries[];
  };
}

interface GlobalTrendResponse {
  indicatorId: string;
  indicatorName: string;
  unit: string;
  source: string;
  sourceUrl: string;
  lastUpdated: string;
  status: 'live' | 'cached' | 'unavailable';
  error?: string;
  countries: string[];
  years: { year: string; [code: string]: string | number | null }[];
}

interface LiveFeedPayload {
  overallStatus: string;
  retrievedAt: string;
  feeds: {
    id: string;
    sourceName: string;
    category: string;
    status: string;
    lastUpdated: string;
    headline: string;
    metricLabel: string;
    metricValue: string;
    detailUrl: string;
  }[];
}

const TREND_LINE_COLORS = ['#285a4b', '#2b567a', '#8c4b30', '#52437d', '#2f6d73', '#a67b2a'];

function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || seconds <= 0) return 'Needs ≥2 events';
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}m ${s}s`;
}

export function AnalyticsModule({ onNavigate }: AnalyticsModuleProps) {
  const { user, token } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [tab, setTab] = useState<AdminAnalyticsTab>('traffic');
  const [range, setRange] = useState<RangeOption>('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');

  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [liveFeed, setLiveFeed] = useState<RecentFeedEvent[]>([]);
  const [autoPoll, setAutoPoll] = useState(true);
  const [lastPolledAt, setLastPolledAt] = useState<string | null>(null);

  const [drilldown, setDrilldown] = useState<ModuleDrilldownData | null>(null);
  const [drilldownLoading, setDrilldownLoading] = useState(false);

  // Global Healthcare Intelligence state (ADMIN only)
  const [globalData, setGlobalData] = useState<GlobalIntelligenceResponse | null>(null);
  const [globalLoading, setGlobalLoading] = useState(false);
  const [globalRefreshing, setGlobalRefreshing] = useState(false);
  const [selectedIndicatorId, setSelectedIndicatorId] = useState('SP.DYN.LE00.IN');
  const [selectedCountryCode, setSelectedCountryCode] = useState<string>('IND');
  const [trendData, setTrendData] = useState<GlobalTrendResponse | null>(null);
  const [trendLoading, setTrendLoading] = useState(false);

  // Public health advisories (openFDA / surveillance)
  const [advisories, setAdvisories] = useState<LiveFeedPayload | null>(null);

  const [denied, setDenied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const buildQuery = useCallback(() => {
    const p = new URLSearchParams({ range });
    if (range === 'custom' && customStart && customEnd) {
      p.set('start', customStart);
      p.set('end', customEnd);
    }
    if (isAdmin && roleFilter !== 'ALL') p.set('role', roleFilter);
    return p.toString();
  }, [range, customStart, customEnd, isAdmin, roleFilter]);

  const loadAnalytics = useCallback(async () => {
    if (!token || user?.role === 'USER') {
      setDenied(true);
      return;
    }
    setDenied(false);
    setError(null);
    try {
      const r = await fetch(`/api/analytics?${buildQuery()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (r.status === 403 || r.status === 401) {
        setDenied(true);
        return;
      }
      if (!r.ok) {
        setError('Could not load analytics data.');
        return;
      }
      const d = (await r.json()) as AnalyticsResponse;
      setAnalytics(d);
      if (d.recentEvents) setLiveFeed(d.recentEvents);
    } catch {
      setError('Unable to reach analytics service.');
    }
  }, [token, user?.role, buildQuery]);

  const pollLiveFeed = useCallback(async () => {
    if (!token || user?.role === 'USER') return;
    try {
      const r = await fetch('/api/analytics/live?limit=30', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (r.ok) {
        const d = (await r.json()) as { events: RecentFeedEvent[]; serverTime: string };
        setLiveFeed(d.events ?? []);
        setLastPolledAt(d.serverTime);
      }
    } catch {
      // Ignore transient poll error
    }
  }, [token, user?.role]);

  const loadGlobal = useCallback(
    async (force = false) => {
      if (!token || !isAdmin) return;
      if (force) setGlobalRefreshing(true);
      else setGlobalLoading(true);
      try {
        const r = await fetch(force ? '/api/analytics/global/refresh' : '/api/analytics/global', {
          method: force ? 'POST' : 'GET',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (r.ok) {
          const d = (await r.json()) as GlobalIntelligenceResponse;
          setGlobalData(d);
        }
      } catch {
        setError('Global healthcare indicator service is temporarily unreachable.');
      } finally {
        setGlobalLoading(false);
        setGlobalRefreshing(false);
      }
    },
    [token, isAdmin],
  );

  const loadTrends = useCallback(
    async (indicatorId: string) => {
      if (!token || !isAdmin) return;
      const meta = globalData?.catalog.find((c) => c.id === indicatorId);
      if (meta && meta.provider !== 'World Bank') {
        setTrendData(null);
        return;
      }
      setTrendLoading(true);
      try {
        const r = await fetch(
          `/api/analytics/global/trends?indicator=${encodeURIComponent(
            indicatorId,
          )}&countries=WLD,IND,USA,GBR,CHN,BRA`,
          { headers: { Authorization: `Bearer ${token}` } },
        );
        if (r.ok) {
          const d = (await r.json()) as GlobalTrendResponse;
          setTrendData(d);
        }
      } catch {
        setTrendData(null);
      } finally {
        setTrendLoading(false);
      }
    },
    [token, isAdmin, globalData?.catalog],
  );

  const openModuleDrilldown = async (moduleName: string) => {
    if (!token || !isAdmin) return;
    setDrilldownLoading(true);
    try {
      const r = await fetch(
        `/api/analytics/module/${encodeURIComponent(moduleName)}?${buildQuery()}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      if (r.ok) {
        const d = (await r.json()) as ModuleDrilldownData;
        setDrilldown(d);
      }
    } finally {
      setDrilldownLoading(false);
    }
  };

  useEffect(() => {
    void loadAnalytics();
    void pollLiveFeed();
  }, [loadAnalytics, pollLiveFeed]);

  useEffect(() => {
    if (!autoPoll || denied || user?.role === 'USER') return;
    const id = window.setInterval(() => {
      void pollLiveFeed();
    }, 10_000);
    return () => window.clearInterval(id);
  }, [autoPoll, denied, user?.role, pollLiveFeed]);

  useEffect(() => {
    if (isAdmin && tab === 'global' && !globalData && !globalLoading) {
      void loadGlobal(false);
    }
  }, [isAdmin, tab, globalData, globalLoading, loadGlobal]);

  useEffect(() => {
    if (isAdmin && tab === 'global' && globalData) {
      void loadTrends(selectedIndicatorId);
    }
  }, [isAdmin, tab, globalData, selectedIndicatorId, loadTrends]);

  useEffect(() => {
    if (denied || user?.role === 'USER' || !token) return;
    fetch('/api/health-feeds', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: LiveFeedPayload | null) => {
        if (d) setAdvisories(d);
      })
      .catch(() => {});
  }, [denied, user?.role, token]);

  const activeSeries = useMemo(() => {
    return globalData?.data.indicators.find((i) => i.indicatorId === selectedIndicatorId) ?? null;
  }, [globalData, selectedIndicatorId]);

  const activeRegional = useMemo(() => {
    return (
      globalData?.data.regionalIndicators.find((i) => i.indicatorId === selectedIndicatorId) ?? null
    );
  }, [globalData, selectedIndicatorId]);

  const exportPlatformCsv = () => {
    if (!analytics?.platform) return;
    const rows = analytics.platform.featureUsage.map((f) =>
      [f.module, f.eventType, f.count, f.uniqueVisitors, f.uniqueUsers]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(','),
    );
    const csv = ['Module,EventType,Count,UniqueVisitors,UniqueUsers', ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `medivision-platform-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (denied || user?.role === 'USER') {
    return (
      <div className="rounded-2xl border border-[#e3bdb1] bg-[#f7e7e2] p-8 text-center space-y-3">
        <Lock className="mx-auto h-9 w-9 text-[#833d26]" />
        <h2 className="font-['Plus_Jakarta_Sans'] text-[20px] font-bold text-[#612715]">
          Analytics Access Restricted
        </h2>
        <p className="mx-auto max-w-md text-[14px] text-[#7a3a26]">
          Platform usage and global healthcare intelligence dashboards are restricted to
          Administrators and authorized Healthcare Professionals. Review your personal records in
          Health History.
        </p>
        {onNavigate && (
          <button
            type="button"
            onClick={() => onNavigate('/modules/history')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#285a4b] px-4 py-2 text-[13px] font-semibold text-white"
          >
            Open My Health History <ArrowRight className="h-4 w-4" />
          </button>
        )}
      </div>
    );
  }

  const riskChartData = analytics
    ? [
        { band: 'Low', count: analytics.riskBandCounts.low, fill: '#285a4b' },
        { band: 'Moderate', count: analytics.riskBandCounts.moderate, fill: '#3f76a8' },
        { band: 'Elevated', count: analytics.riskBandCounts.elevated, fill: '#b56847' },
      ]
    : [];

  const consultationData = analytics
    ? [
        { status: 'Requested', count: analytics.consultationByStatus.requested },
        { status: 'Accepted', count: analytics.consultationByStatus.accepted },
        { status: 'Declined', count: analytics.consultationByStatus.declined },
        { status: 'Closed', count: analytics.consultationByStatus.closed },
      ]
    : [];

  // HEALTHCARE_PROFESSIONAL scoped view (NO platform traffic, NO datasets/models)
  if (!isAdmin) {
    return (
      <div className="space-y-6">
        <div className="rounded-2xl border border-[#d1c7e4] bg-[#eee8f6] p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[12px] font-semibold uppercase tracking-wider text-[#52437d]">
              Healthcare Professional Scoped Analytics
            </div>
            <h2 className="mt-0.5 font-['Plus_Jakarta_Sans'] text-[20px] font-bold text-[#251e38]">
              Authorized &amp; Consented Patient Metrics Only
            </h2>
            <p className="text-[12px] text-[#504569]">
              Includes only your assigned consultations and records explicitly shared by patients.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadAnalytics()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#52437d] px-3.5 py-2 text-[12px] font-semibold text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-[#e3bdb1] bg-[#f6e5df] px-4 py-2.5 text-[13px] text-[#833d26]">
            {error}
          </div>
        )}

        {analytics && (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {Object.entries(analytics.summary).map(([key, value]) => (
                <div key={key} className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-[#5a6964]">
                    {key.replace(/([A-Z])/g, ' $1').trim()}
                  </div>
                  <div className="mt-1 font-['Plus_Jakarta_Sans'] text-[28px] font-bold text-[#1f2c27]">
                    {value}
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-5">
                <h3 className="font-['Plus_Jakarta_Sans'] text-[16px] font-bold text-[#1f2c27]">
                  Consented Risk Bands
                </h3>
                <div className="mt-3 h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={riskChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#dbd7ce" />
                      <XAxis dataKey="band" stroke="#53605b" fontSize={12} />
                      <YAxis stroke="#53605b" fontSize={12} allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="count" name="Shared Assessments" radius={[4, 4, 0, 0]}>
                        {riskChartData.map((row) => (
                          <Cell key={row.band} fill={row.fill} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-5">
                <h3 className="font-['Plus_Jakarta_Sans'] text-[16px] font-bold text-[#1f2c27]">
                  Assigned Consultations by Status
                </h3>
                <div className="mt-3 h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={consultationData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#dbd7ce" />
                      <XAxis dataKey="status" stroke="#53605b" fontSize={12} />
                      <YAxis stroke="#53605b" fontSize={12} allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="count" name="Consultations" fill="#2b567a" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </>
        )}

        <div className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-5 space-y-3">
          <h3 className="font-['Plus_Jakarta_Sans'] text-[16px] font-bold text-[#1f2c27]">
            Your Recent Activity Log
          </h3>
          {liveFeed.length === 0 ? (
            <p className="text-[13px] text-[#5a6964]">No activity events recorded for your account yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-[12px]">
                <thead className="border-b border-[#dad6cd] text-[11px] uppercase text-[#4d5b56]">
                  <tr>
                    <th className="py-2 pr-3">Time</th>
                    <th className="py-2 pr-3">Event</th>
                    <th className="py-2 pr-3">Module</th>
                    <th className="py-2">Device</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e3dfd6]">
                  {liveFeed.slice(0, 12).map((ev) => (
                    <tr key={ev.id}>
                      <td className="py-2 pr-3 font-['IBM_Plex_Mono'] text-[11px]">
                        {new Date(ev.timestamp).toLocaleString()}
                      </td>
                      <td className="py-2 pr-3 font-semibold text-[#285a4b]">{ev.eventType}</td>
                      <td className="py-2 pr-3">{ev.module}</td>
                      <td className="py-2 capitalize">{ev.deviceCategory}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ADMIN: Full Platform Usage & Global Healthcare Intelligence Dashboard
  const pf = analytics?.platform;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#c6dbd0] bg-[#e5f0e9] p-5">
        <div>
          <div className="text-[12px] font-semibold uppercase tracking-wider text-[#245646]">
            Administrator Analytics Suite
          </div>
          <h2 className="mt-0.5 font-['Plus_Jakarta_Sans'] text-[21px] font-bold text-[#1a332a]">
            Platform Usage &amp; Global Healthcare Intelligence
          </h2>
          <p className="text-[12px] text-[#3a5c50]">
            Real tracked MediVision AI events are strictly separated from external World Bank and WHO GHO public health statistics.
          </p>
        </div>
        {onNavigate && (
          <button
            type="button"
            onClick={() => onNavigate('/dashboard/admin')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#285a4b] px-3.5 py-2 text-[12px] font-semibold text-white"
          >
            <ShieldCheck className="h-4 w-4" /> Admin Console
          </button>
        )}
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#d9d5cc] pb-3">
        {[
          { id: 'traffic' as AdminAnalyticsTab, label: 'Live Platform Activity & Traffic', icon: Activity },
          { id: 'modules' as AdminAnalyticsTab, label: 'Module & Feature Usage', icon: BarChart3 },
          { id: 'global' as AdminAnalyticsTab, label: 'Global Healthcare Intelligence', icon: Globe2 },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-[13px] font-semibold transition-colors ${
                active
                  ? 'bg-[#285a4b] text-[#f7f5f0]'
                  : 'border border-[#d5d1c8] bg-[#f7f4ed] text-[#33423d] hover:bg-[#e9e5dc]'
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-xl border border-[#e3bdb1] bg-[#f6e5df] px-4 py-2.5 text-[13px] text-[#833d26]">
          {error}
        </div>
      )}

      {/* Global filter bar for tabs 1 & 2 */}
      {tab !== 'global' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            {(['today', '7d', '30d', '90d', 'custom'] as RangeOption[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold uppercase ${
                  range === r
                    ? 'bg-[#285a4b] text-white'
                    : 'border border-[#d0ccc2] bg-[#efebe2] text-[#35443f]'
                }`}
              >
                {r}
              </button>
            ))}
            {range === 'custom' && (
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="rounded-lg border border-[#cbc7bd] bg-white px-2 py-1 text-[12px]"
                />
                <span className="text-[12px] text-[#55645e]">to</span>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="rounded-lg border border-[#cbc7bd] bg-white px-2 py-1 text-[12px]"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="rounded-lg border border-[#cbc7bd] bg-[#fbfaf6] px-2.5 py-1.5 text-[12px]"
              aria-label="Filter analytics by role"
            >
              <option value="ALL">All Roles</option>
              <option value="ADMIN">ADMIN</option>
              <option value="HEALTHCARE_PROFESSIONAL">HEALTHCARE_PROFESSIONAL</option>
              <option value="USER">USER</option>
              <option value="ANONYMOUS">ANONYMOUS</option>
            </select>
            <button
              type="button"
              onClick={() => void loadAnalytics()}
              className="inline-flex items-center gap-1 rounded-lg border border-[#c6dbd0] bg-[#e3efe8] px-3 py-1.5 text-[12px] font-semibold text-[#1f5041]"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
            <button
              type="button"
              onClick={exportPlatformCsv}
              disabled={!pf || pf.featureUsage.length === 0}
              className="inline-flex items-center gap-1 rounded-lg border border-[#cbc7bd] bg-[#efebe2] px-3 py-1.5 text-[12px] font-semibold text-[#2e3d38] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
          </div>
        </div>
      )}

      {/* TAB 1: LIVE PLATFORM ACTIVITY & TRAFFIC */}
      {tab === 'traffic' && pf && (
        <div className="space-y-6">
          <div className="rounded-xl border border-[#c3d9cc] bg-[#eef5f0] px-4 py-2.5 text-[12px] font-medium text-[#215243]">
            Section 1 — <strong>Live MediVision AI Platform Activity</strong>: Deduplicated real events collected in this app (no fake visitors, no clinical chat content, visitor identifiers hashed server-side).
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {[
              { label: 'Total Visits', val: pf.traffic.totalVisits },
              { label: 'Unique Visitors', val: pf.traffic.uniqueVisitors },
              { label: 'Registered Users', val: pf.traffic.registeredUsers },
              { label: 'Active Users', val: pf.traffic.activeUsers },
              { label: 'Page Views', val: pf.traffic.pageViews },
              { label: 'DAU (24h)', val: pf.traffic.dau },
              { label: 'WAU (7d)', val: pf.traffic.wau },
              { label: 'MAU (30d)', val: pf.traffic.mau },
              { label: 'New Registrations', val: pf.traffic.newRegistrations },
              { label: 'Returning Visitors', val: pf.traffic.returningVisitors },
              { label: 'Anonymous Visitors', val: pf.traffic.anonymousVisitors },
              { label: 'Successful Logins', val: pf.traffic.loginSuccessCount },
              { label: 'Failed Logins', val: pf.traffic.loginFailedCount },
              { label: 'Sessions', val: pf.traffic.sessionCount },
              { label: 'Avg Session Duration', val: formatDuration(pf.traffic.avgSessionDurationSeconds) },
            ].map((kpi) => (
              <div key={kpi.label} className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-4">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-[#5a6964]">
                  {kpi.label}
                </div>
                <div className="mt-1 font-['Plus_Jakarta_Sans'] text-[22px] font-bold text-[#1f2c27]">
                  {kpi.val}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8 rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-5">
              <h3 className="font-['Plus_Jakarta_Sans'] text-[16px] font-bold text-[#1f2c27]">
                Daily Platform Traffic &amp; Page Views
              </h3>
              <p className="text-[12px] text-[#56655f]">Aggregated from persisted real application events</p>
              <div className="mt-3 h-64 w-full">
                {pf.dailyTrends.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-[13px] text-[#5c6a65]">
                    No events recorded in the selected date window yet.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={pf.dailyTrends}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#dbd7ce" />
                      <XAxis dataKey="date" stroke="#53605b" fontSize={11} />
                      <YAxis stroke="#53605b" fontSize={11} allowDecimals={false} />
                      <Tooltip />
                      <Legend />
                      <Area type="monotone" dataKey="pageViews" name="Page Views" stroke="#285a4b" fill="#dcebe2" />
                      <Area type="monotone" dataKey="uniqueVisitors" name="Unique Visitors" stroke="#2b567a" fill="#e1ecf5" />
                      <Line type="monotone" dataKey="logins" name="Logins" stroke="#8c4b30" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="lg:col-span-4 rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-5 space-y-4">
              <div>
                <h3 className="font-['Plus_Jakarta_Sans'] text-[15px] font-bold text-[#1f2c27]">
                  Device Categories
                </h3>
                <div className="mt-2 space-y-1.5 text-[12px]">
                  {pf.deviceBreakdown.length === 0 ? (
                    <p className="text-[#5c6a65]">No device data yet.</p>
                  ) : (
                    pf.deviceBreakdown.map((d) => (
                      <div key={d.device} className="flex items-center justify-between rounded-lg bg-[#efebe2] px-3 py-1.5">
                        <span className="capitalize font-medium">{d.device}</span>
                        <span className="font-['IBM_Plex_Mono'] font-semibold">{d.count}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
              <div>
                <h3 className="font-['Plus_Jakarta_Sans'] text-[15px] font-bold text-[#1f2c27]">
                  Role Activity Mix
                </h3>
                <div className="mt-2 space-y-1.5 text-[12px]">
                  {pf.roleBreakdown.map((r) => (
                    <div key={r.role} className="flex items-center justify-between rounded-lg bg-[#e9f0ec] px-3 py-1.5">
                      <span className="font-medium text-[#214f41]">{r.role}</span>
                      <span className="font-['IBM_Plex_Mono'] font-semibold">{r.count} ({r.uniqueUsers} uniq)</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-5 rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-5 space-y-3">
              <h3 className="font-['Plus_Jakarta_Sans'] text-[16px] font-bold text-[#1f2c27]">
                Top Visited Pages
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[12px]">
                  <thead className="border-b border-[#dad6cd] text-[11px] uppercase text-[#4d5b56]">
                    <tr>
                      <th className="py-2 pr-2">Page</th>
                      <th className="py-2 pr-2 text-right">Views</th>
                      <th className="py-2 text-right">Unique</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e3dfd6]">
                    {pf.topPages.map((p) => (
                      <tr key={p.page}>
                        <td className="py-2 pr-2 font-['IBM_Plex_Mono'] text-[11px] text-[#285a4b]">{p.page}</td>
                        <td className="py-2 pr-2 text-right font-semibold">{p.views}</td>
                        <td className="py-2 text-right text-[#55645e]">{p.uniqueVisitors}</td>
                      </tr>
                    ))}
                    {pf.topPages.length === 0 && (
                      <tr><td colSpan={3} className="py-4 text-center text-[#5c6a65]">No page views yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-7 rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Radio className={`h-4 w-4 ${autoPoll ? 'text-[#285a4b]' : 'text-[#6c7874]'}`} />
                  <h3 className="font-['Plus_Jakarta_Sans'] text-[16px] font-bold text-[#1f2c27]">
                    Near-Real-Time Activity Feed
                  </h3>
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                  <label className="inline-flex items-center gap-1.5 font-semibold text-[#33423d]">
                    <input
                      type="checkbox"
                      checked={autoPoll}
                      onChange={(e) => setAutoPoll(e.target.checked)}
                      className="accent-[#285a4b]"
                    />
                    Auto-poll 10s
                  </label>
                  <button
                    type="button"
                    onClick={() => void pollLiveFeed()}
                    className="rounded-lg border border-[#cbc7bd] bg-[#efebe2] px-2 py-1 font-semibold"
                  >
                    Poll Now
                  </button>
                </div>
              </div>
              {lastPolledAt && (
                <div className="text-[11px] text-[#606e69]">
                  Last polled: {new Date(lastPolledAt).toLocaleTimeString()} · Metadata only (no clinical content)
                </div>
              )}
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full min-w-[520px] text-left text-[12px]">
                  <thead className="sticky top-0 bg-[#efebe2] text-[10px] uppercase text-[#4d5b56]">
                    <tr>
                      <th className="px-2 py-2">Time</th>
                      <th className="px-2 py-2">Event</th>
                      <th className="px-2 py-2">Module</th>
                      <th className="px-2 py-2">Role</th>
                      <th className="px-2 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e3dfd6]">
                    {liveFeed.map((ev) => (
                      <tr key={ev.id}>
                        <td className="px-2 py-1.5 font-['IBM_Plex_Mono'] text-[10px] whitespace-nowrap">
                          {new Date(ev.timestamp).toLocaleTimeString()}
                        </td>
                        <td className="px-2 py-1.5 font-semibold text-[#285a4b]">{ev.eventType}</td>
                        <td className="px-2 py-1.5">{ev.module}</td>
                        <td className="px-2 py-1.5 text-[10px]">{ev.userRole}</td>
                        <td className="px-2 py-1.5">
                          <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            ev.status === 'success' ? 'bg-[#dcebe2] text-[#215243]' : 'bg-[#f6e4de] text-[#843d26]'
                          }`}>
                            {ev.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MODULE & FEATURE USAGE */}
      {tab === 'modules' && pf && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-[#c6dbd0] bg-[#e5f0e9] p-5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[#245646]">Most Used Module</div>
              <div className="mt-1 font-['Plus_Jakarta_Sans'] text-[18px] font-bold text-[#1a332a]">
                {pf.mostUsedModule ?? 'Not enough data yet'}
              </div>
            </div>
            <div className="rounded-2xl border border-[#e3d2a4] bg-[#f6efd9] p-5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[#75581b]">Least Used Core Module</div>
              <div className="mt-1 font-['Plus_Jakarta_Sans'] text-[18px] font-bold text-[#5e4613]">
                {pf.leastUsedModule ?? 'Not enough data yet'}
              </div>
            </div>
            <div className="rounded-2xl border border-[#c5d7e8] bg-[#e5eef6] p-5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[#224766]">Returning Rate</div>
              <div className="mt-1 font-['Plus_Jakarta_Sans'] text-[18px] font-bold text-[#1d3952]">
                {pf.retention.returningRatePct != null ? `${pf.retention.returningRatePct}%` : 'Insufficient history'}
              </div>
              <div className="text-[11px] text-[#3a5c78]">
                {pf.retention.multiDayActiveUsers} multi-day active visitor(s)
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7 rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-5">
              <h3 className="font-['Plus_Jakarta_Sans'] text-[16px] font-bold text-[#1f2c27]">
                Module Usage Ranking (Click row below to drill down)
              </h3>
              <div className="mt-3 h-72 w-full">
                {pf.moduleRanking.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-[13px] text-[#5c6a65]">
                    No module events recorded yet.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={pf.moduleRanking.slice(0, 10)} layout="vertical" margin={{ left: 40 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#dbd7ce" />
                      <XAxis type="number" stroke="#53605b" fontSize={11} allowDecimals={false} />
                      <YAxis type="category" dataKey="module" width={140} stroke="#53605b" fontSize={11} />
                      <Tooltip />
                      <Bar dataKey="events" name="Events" fill="#2f6d73" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-5">
              <h3 className="font-['Plus_Jakarta_Sans'] text-[16px] font-bold text-[#1f2c27]">
                Consultations &amp; Risk Bands
              </h3>
              <div className="mt-3 h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={consultationData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#dbd7ce" />
                    <XAxis dataKey="status" stroke="#53605b" fontSize={11} />
                    <YAxis stroke="#53605b" fontSize={11} allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="count" name="Consultations" fill="#52437d" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-6 rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-5 space-y-3">
              <h3 className="font-['Plus_Jakarta_Sans'] text-[16px] font-bold text-[#1f2c27]">
                Interactive Module Table (Click for Drill-Down)
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[12px]">
                  <thead className="border-b border-[#dad6cd] text-[11px] uppercase text-[#4d5b56]">
                    <tr>
                      <th className="py-2 pr-2">Module</th>
                      <th className="py-2 pr-2 text-right">Events</th>
                      <th className="py-2 text-right">Unique Actors</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e3dfd6]">
                    {pf.moduleRanking.map((m) => (
                      <tr
                        key={m.module}
                        onClick={() => void openModuleDrilldown(m.module)}
                        className="cursor-pointer hover:bg-[#e3efe8]"
                      >
                        <td className="py-2 pr-2 font-semibold text-[#245646] underline decoration-dotted">
                          {m.module}
                        </td>
                        <td className="py-2 pr-2 text-right font-['IBM_Plex_Mono']">{m.events}</td>
                        <td className="py-2 text-right font-['IBM_Plex_Mono']">{m.uniqueUsers}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-6 rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-5 space-y-3">
              <h3 className="font-['Plus_Jakarta_Sans'] text-[16px] font-bold text-[#1f2c27]">
                Feature Event Usage
              </h3>
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full text-left text-[12px]">
                  <thead className="sticky top-0 bg-[#efebe2] text-[10px] uppercase text-[#4d5b56]">
                    <tr>
                      <th className="px-2 py-2">Module</th>
                      <th className="px-2 py-2">Feature Event</th>
                      <th className="px-2 py-2 text-right">Count</th>
                      <th className="px-2 py-2 text-right">Unique</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e3dfd6]">
                    {pf.featureUsage.map((f) => (
                      <tr key={`${f.module}-${f.eventType}`}>
                        <td className="px-2 py-1.5">{f.module}</td>
                        <td className="px-2 py-1.5 font-['IBM_Plex_Mono'] text-[11px] text-[#285a4b]">{f.eventType}</td>
                        <td className="px-2 py-1.5 text-right font-semibold">{f.count}</td>
                        <td className="px-2 py-1.5 text-right">{f.uniqueVisitors}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {(drilldown || drilldownLoading) && (
            <div className="rounded-2xl border border-[#b4cfc0] bg-[#eaf3ee] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-['Plus_Jakarta_Sans'] text-[17px] font-bold text-[#1c3f34]">
                  {drilldownLoading ? 'Loading module drill-down...' : `Module Drill-Down: ${drilldown?.module}`}
                </h3>
                {drilldown && (
                  <button
                    type="button"
                    onClick={() => setDrilldown(null)}
                    aria-label="Close drill-down"
                    className="rounded-lg p-1 text-[#215243] hover:bg-[#d5e7dc]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              {drilldown && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <div className="rounded-xl border border-[#c3d9cc] bg-[#f6fbf8] p-3 text-[12px]">
                    <div className="font-semibold text-[#215243]">Summary</div>
                    <div className="mt-1">Total events: <strong>{drilldown.totalEvents}</strong></div>
                    <div>Unique actors: <strong>{drilldown.uniqueUsers}</strong></div>
                    <div className="mt-1 text-[11px] text-[#4c6b60]">
                      By role: {Object.entries(drilldown.byRole).map(([r, n]) => `${r} (${n})`).join(', ') || 'None'}
                    </div>
                  </div>
                  <div className="md:col-span-2 rounded-xl border border-[#c3d9cc] bg-[#f6fbf8] p-3 text-[12px]">
                    <div className="font-semibold text-[#215243] mb-1">Feature Breakdown</div>
                    <div className="flex flex-wrap gap-2">
                      {drilldown.features.map((f) => (
                        <span key={f.eventType} className="rounded-md bg-[#dcebe2] px-2 py-1 font-['IBM_Plex_Mono'] text-[11px] text-[#1f5041]">
                          {f.eventType}: {f.count}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: GLOBAL HEALTHCARE & PUBLIC HEALTH INTELLIGENCE */}
      {tab === 'global' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#c5d7e8] bg-[#e5eef6] p-4">
            <div className="space-y-0.5">
              <div className="text-[12px] font-bold uppercase tracking-wide text-[#224766]">
                Section 2 &amp; 3 — External Global Public Health Statistics (World Bank + WHO GHO)
              </div>
              <p className="text-[12px] text-[#335775]">
                {globalData
                  ? `Served from ${globalData.servedFrom.toUpperCase()} · Last fetched ${new Date(globalData.data.fetchedAt).toLocaleString()} · No fabricated fallback figures.`
                  : 'Loading authoritative public health indicators...'}
              </p>
            </div>
            <button
              type="button"
              disabled={globalRefreshing || globalLoading}
              onClick={() => void loadGlobal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2b567a] px-3.5 py-2 text-[12px] font-semibold text-white disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${globalRefreshing ? 'animate-spin' : ''}`} />
              {globalRefreshing ? 'Refreshing Live APIs...' : 'Refresh Global Data'}
            </button>
          </div>

          {globalLoading && !globalData && (
            <div className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-10 text-center text-[14px] text-[#55645e]">
              Fetching live World Bank &amp; WHO Global Health Observatory indicators...
            </div>
          )}

          {globalData && (
            <>
              {/* Indicator Picker */}
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-4">
                <span className="text-[12px] font-semibold text-[#4c5b56] mr-1">Indicator:</span>
                {globalData.catalog.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedIndicatorId(cat.id)}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                      selectedIndicatorId === cat.id
                        ? 'bg-[#2b567a] text-white'
                        : 'border border-[#cfcbc2] bg-[#efebe2] text-[#33423d] hover:bg-[#e1e8ee]'
                    }`}
                  >
                    {cat.shortLabel}
                    <span className="ml-1 opacity-75">({cat.provider === 'WHO GHO' ? 'WHO' : 'WB'})</span>
                  </button>
                ))}
              </div>

              {/* Section 2: Latest Available Global Healthcare Statistics */}
              {activeSeries && (
                <div className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-5 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#2f6d73]">
                        Section 2 — Latest Available Global Statistics · {activeSeries.category}
                      </div>
                      <h3 className="font-['Plus_Jakarta_Sans'] text-[19px] font-bold text-[#1f2c27]">
                        {activeSeries.indicatorName}
                      </h3>
                      <p className="text-[12px] text-[#55645e]">{activeSeries.methodNotes}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span
                        className={`rounded-md px-2 py-1 font-bold uppercase ${
                          activeSeries.status === 'live'
                            ? 'bg-[#dcebe2] text-[#215243]'
                            : activeSeries.status === 'cached'
                              ? 'bg-[#f6efd9] text-[#6d5318]'
                              : 'bg-[#f6e4de] text-[#843d26]'
                        }`}
                      >
                        {activeSeries.status}
                      </span>
                      <span className="rounded-md border border-[#d0ccc2] bg-[#efebe2] px-2 py-1 font-['IBM_Plex_Mono']">
                        Latest year: {activeSeries.latestYear}
                      </span>
                      <a
                        href={activeSeries.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#2b567a] hover:underline"
                      >
                        {activeSeries.source} <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>

                  {activeSeries.status === 'unavailable' ? (
                    <div className="rounded-xl border border-[#e3bdb1] bg-[#f6e5df] p-4 text-[13px] text-[#833d26]">
                      Indicator temporarily unavailable ({activeSeries.error || 'external API unreachable'}). No placeholder values are displayed.
                    </div>
                  ) : (
                    <>
                      <WorldHealthMap
                        indicatorName={activeSeries.indicatorName}
                        unit={activeSeries.unit}
                        source={activeSeries.source}
                        points={activeSeries.points}
                        selectedCode={selectedCountryCode}
                        onSelectCountry={(cc) => setSelectedCountryCode(cc)}
                      />

                      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                        <div>
                          <h4 className="mb-2 font-['Plus_Jakarta_Sans'] text-[14px] font-bold text-[#1f2c27]">
                            Country Comparison ({activeSeries.unit})
                          </h4>
                          <div className="h-64 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <BarChart data={activeSeries.points.filter((p) => p.code !== 'WLD')}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#dbd7ce" />
                                <XAxis dataKey="code" stroke="#53605b" fontSize={11} />
                                <YAxis stroke="#53605b" fontSize={11} />
                                <Tooltip />
                                <Bar dataKey="value" name={activeSeries.unit} fill="#2f6d73" radius={[4, 4, 0, 0]} />
                              </BarChart>
                            </ResponsiveContainer>
                          </div>
                        </div>

                        <div>
                          <h4 className="mb-2 font-['Plus_Jakarta_Sans'] text-[14px] font-bold text-[#1f2c27]">
                            Regional Comparison ({activeRegional ? activeRegional.unit : activeSeries.unit})
                          </h4>
                          <div className="h-64 w-full">
                            {activeRegional && activeRegional.points.length > 0 ? (
                              <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={activeRegional.points}>
                                  <CartesianGrid strokeDasharray="3 3" stroke="#dbd7ce" />
                                  <XAxis dataKey="code" stroke="#53605b" fontSize={11} />
                                  <YAxis stroke="#53605b" fontSize={11} />
                                  <Tooltip />
                                  <Bar dataKey="value" name={activeRegional.unit} fill="#52437d" radius={[4, 4, 0, 0]} />
                                </BarChart>
                              </ResponsiveContainer>
                            ) : (
                              <div className="flex h-full items-center justify-center rounded-xl border border-[#e0dcd2] bg-[#f1ede4] px-4 text-center text-[12px] text-[#55645e]">
                                Regional aggregate breakdown is available for core World Bank indicators (Life Expectancy, Diabetes, NCD Mortality, Maternal Mortality, DPT Immunization, Physicians).
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Section 3: Historical Worldwide Healthcare Trends */}
              <div className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#52437d]">
                      <TrendingUp className="h-3.5 w-3.5" />
                      Section 3 — Historical Worldwide Healthcare Trends (2000–2026)
                    </div>
                    <h3 className="font-['Plus_Jakarta_Sans'] text-[17px] font-bold text-[#1f2c27]">
                      {trendData ? trendData.indicatorName : 'Multi-Year Time Series'}
                    </h3>
                  </div>
                  {trendData && (
                    <span className="font-['IBM_Plex_Mono'] text-[11px] text-[#55645e]">
                      {trendData.source} · Updated {trendData.lastUpdated}
                    </span>
                  )}
                </div>

                {trendLoading ? (
                  <div className="h-64 flex items-center justify-center text-[13px] text-[#55645e]">
                    Loading historical multi-year series...
                  </div>
                ) : trendData && trendData.years.length > 0 ? (
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={trendData.years}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#dbd7ce" />
                        <XAxis dataKey="year" stroke="#53605b" fontSize={11} />
                        <YAxis stroke="#53605b" fontSize={11} />
                        <Tooltip />
                        <Legend />
                        {trendData.countries.map((cc, idx) => (
                          <Line
                            key={cc}
                            type="monotone"
                            dataKey={cc}
                            name={cc}
                            stroke={TREND_LINE_COLORS[idx % TREND_LINE_COLORS.length]}
                            strokeWidth={cc === 'WLD' ? 3 : 2}
                            dot={false}
                            connectNulls
                          />
                        ))}
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="rounded-xl border border-[#e0dcd2] bg-[#f1ede4] p-5 text-[13px] text-[#55645e]">
                    Multi-year historical line series are available for World Bank indicators. Select any `(WB)` indicator pill above to inspect 2000–2026 trends.
                  </div>
                )}
              </div>

              {/* Full Metadata Catalog Table */}
              <div className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-5 space-y-3">
                <h3 className="font-['Plus_Jakarta_Sans'] text-[16px] font-bold text-[#1f2c27]">
                  Global Health Data Sources &amp; Methodology Table
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-left text-[12px]">
                    <thead className="border-b border-[#dad6cd] bg-[#ebe7de] text-[10px] uppercase text-[#4d5b56]">
                      <tr>
                        <th className="px-3 py-2.5">Indicator</th>
                        <th className="px-3 py-2.5">Source</th>
                        <th className="px-3 py-2.5">Latest Year</th>
                        <th className="px-3 py-2.5">Last Updated</th>
                        <th className="px-3 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e3dfd6]">
                      {globalData.data.indicators.map((ind) => (
                        <tr
                          key={ind.indicatorId}
                          onClick={() => setSelectedIndicatorId(ind.indicatorId)}
                          className="cursor-pointer hover:bg-[#e5eef6]"
                        >
                          <td className="px-3 py-2 font-semibold text-[#1f2c27]">
                            {ind.indicatorName}
                            <div className="text-[11px] font-normal text-[#5a6964]">{ind.coverage}</div>
                          </td>
                          <td className="px-3 py-2">{ind.source}</td>
                          <td className="px-3 py-2 font-['IBM_Plex_Mono']">{ind.latestYear}</td>
                          <td className="px-3 py-2 font-['IBM_Plex_Mono'] text-[11px]">{ind.lastUpdated}</td>
                          <td className="px-3 py-2">
                            <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                              ind.status === 'live'
                                ? 'bg-[#dcebe2] text-[#215243]'
                                : ind.status === 'cached'
                                  ? 'bg-[#f6efd9] text-[#6d5318]'
                                  : 'bg-[#f6e4de] text-[#843d26]'
                            }`}>
                              {ind.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* Public Health Advisories (openFDA / surveillance) */}
          {advisories && advisories.feeds && advisories.feeds.length > 0 && (
            <div className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-5 space-y-3">
              <h3 className="font-['Plus_Jakarta_Sans'] text-[16px] font-bold text-[#1f2c27]">
                External Public Health Safety Notices ({advisories.overallStatus})
              </h3>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {advisories.feeds.map((feed) => (
                  <div key={feed.id} className="rounded-xl border border-[#dfdacf] bg-[#f2eee6] p-4 space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-semibold uppercase text-[#2d587c]">
                      <span>{feed.sourceName}</span>
                      <span>{feed.status}</span>
                    </div>
                    <div className="text-[13px] font-semibold text-[#1f2c27]">{feed.headline}</div>
                    <div className="flex items-center justify-between text-[11px] text-[#55645e]">
                      <span>{feed.metricLabel}: <strong>{feed.metricValue}</strong></span>
                      <a href={feed.detailUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[#2b567a] hover:underline">
                        Source <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
