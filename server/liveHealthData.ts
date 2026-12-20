export interface LiveFeedRecord {
  id: string;
  sourceName: string;
  category: string;
  status: 'Live' | 'Cached' | 'Historical';
  retrievedAt: string;
  lastUpdated: string;
  headline: string;
  metricLabel: string;
  metricValue: string;
  detailUrl: string;
}

interface CacheEntry {
  fetchedAtMs: number;
  data: LiveFeedRecord[];
}

const CACHE_TTL_MS = 1000 * 60 * 10; // 10 minutes
let memoryCache: CacheEntry | null = null;

async function fetchJsonWithTimeout(url: string, timeoutMs = 4500): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function getPublicHealthFeeds(): Promise<{
  feeds: LiveFeedRecord[];
  overallStatus: 'Live' | 'Cached' | 'Historical';
  retrievedAt: string;
}> {
  const nowIso = new Date().toISOString();

  if (memoryCache && Date.now() - memoryCache.fetchedAtMs < CACHE_TTL_MS) {
    return {
      feeds: memoryCache.data.map((f) => ({ ...f, status: f.status === 'Live' ? 'Cached' : f.status })),
      overallStatus: 'Cached',
      retrievedAt: nowIso,
    };
  }

  const results: LiveFeedRecord[] = [];
  let hadLive = false;

  // 1. openFDA Drug Enforcement / Recall public feed
  try {
    const fdaJson = (await fetchJsonWithTimeout(
      'https://api.fda.gov/drug/enforcement.json?limit=3&sort=report_date:desc',
    )) as {
      meta?: { last_updated?: string };
      results?: { recall_number?: string; reason_for_recall?: string; report_date?: string }[];
    };

    const metaUpdated = fdaJson?.meta?.last_updated ?? 'Unknown';
    const first = fdaJson?.results?.[0];
    if (first) {
      hadLive = true;
      results.push({
        id: 'openfda-drug-recalls',
        sourceName: 'U.S. FDA (openFDA Drug Enforcement API)',
        category: 'Pharmacovigilance / Drug Safety',
        status: 'Live',
        retrievedAt: nowIso,
        lastUpdated: metaUpdated,
        headline: (first.reason_for_recall ?? 'Recent enforcement notice').slice(0, 140),
        metricLabel: 'Latest Report Date',
        metricValue: first.report_date ?? metaUpdated,
        detailUrl: 'https://open.fda.gov/apis/drug/enforcement/',
      });
    }
  } catch {
    results.push({
      id: 'openfda-drug-recalls',
      sourceName: 'U.S. FDA (openFDA Drug Enforcement API)',
      category: 'Pharmacovigilance / Drug Safety',
      status: 'Historical',
      retrievedAt: nowIso,
      lastUpdated: 'Unavailable from container network',
      headline: 'Live openFDA query unreachable right now; retry later or run locally with outbound internet.',
      metricLabel: 'Status',
      metricValue: 'Offline fallback',
      detailUrl: 'https://open.fda.gov/apis/drug/enforcement/',
    });
  }

  // 2. disease.sh global respiratory surveillance aggregate
  try {
    const globalJson = (await fetchJsonWithTimeout('https://disease.sh/v3/covid-19/all')) as {
      updated?: number;
      active?: number;
      population?: number;
    };
    if (typeof globalJson?.active === 'number') {
      hadLive = true;
      results.push({
        id: 'diseasesh-global',
        sourceName: 'disease.sh Public Surveillance API',
        category: 'Global Respiratory Epidemiology',
        status: 'Live',
        retrievedAt: nowIso,
        lastUpdated: globalJson.updated ? new Date(globalJson.updated).toISOString() : nowIso,
        headline: 'Aggregated publicly reported global active COVID-19 case telemetry.',
        metricLabel: 'Reported Active Cases',
        metricValue: globalJson.active.toLocaleString('en-US'),
        detailUrl: 'https://disease.sh/',
      });
    }
  } catch {
    results.push({
      id: 'diseasesh-global',
      sourceName: 'disease.sh Public Surveillance API',
      category: 'Global Respiratory Epidemiology',
      status: 'Historical',
      retrievedAt: nowIso,
      lastUpdated: 'Unavailable from container network',
      headline: 'Public epidemiology feed could not be reached; no synthetic numbers are shown as live.',
      metricLabel: 'Status',
      metricValue: 'Offline fallback',
      detailUrl: 'https://disease.sh/',
    });
  }

  if (hadLive) {
    memoryCache = { fetchedAtMs: Date.now(), data: results };
  }

  return {
    feeds: results,
    overallStatus: hadLive ? 'Live' : 'Historical',
    retrievedAt: nowIso,
  };
}
