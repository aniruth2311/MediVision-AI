import type { GlobalHealthCacheShape, GlobalIndicatorSeries } from './store.js';

export interface GlobalIndicatorMeta {
  id: string;
  provider: 'World Bank' | 'WHO GHO';
  label: string;
  shortLabel: string;
  category:
    | 'Life Expectancy'
    | 'Disease Burden & NCD'
    | 'Maternal & Child Health'
    | 'Workforce & Access'
    | 'Vaccination Coverage'
    | 'Mortality';
  unit: string;
  coverage: string;
  methodNotes: string;
  sourceUrl: string;
}

export const GLOBAL_INDICATORS: GlobalIndicatorMeta[] = [
  {
    id: 'SP.DYN.LE00.IN',
    provider: 'World Bank',
    label: 'Life expectancy at birth, total (years)',
    shortLabel: 'Life Expectancy',
    category: 'Life Expectancy',
    unit: 'years',
    coverage: 'Global & 200+ economies',
    methodNotes: 'Derived from UN World Population Prospects & national vital statistics via World Bank Open Data API.',
    sourceUrl: 'https://data.worldbank.org/indicator/SP.DYN.LE00.IN',
  },
  {
    id: 'SH.STA.DIAB.ZS',
    provider: 'World Bank',
    label: 'Diabetes prevalence (% of population ages 20–79)',
    shortLabel: 'Diabetes Prevalence',
    category: 'Disease Burden & NCD',
    unit: '%',
    coverage: 'IDF Atlas estimates via World Bank',
    methodNotes: 'Age-adjusted prevalence of type 1 and type 2 diabetes among adults aged 20–79.',
    sourceUrl: 'https://data.worldbank.org/indicator/SH.STA.DIAB.ZS',
  },
  {
    id: 'SH.DTH.NCOM.ZS',
    provider: 'World Bank',
    label: 'Cause of death, by non-communicable diseases (% of total)',
    shortLabel: 'NCD Mortality Share',
    category: 'Disease Burden & NCD',
    unit: '% of deaths',
    coverage: 'WHO Global Health Estimates via World Bank',
    methodNotes: 'Includes cardiovascular disease, cancers, diabetes, and chronic respiratory diseases.',
    sourceUrl: 'https://data.worldbank.org/indicator/SH.DTH.NCOM.ZS',
  },
  {
    id: 'SH.DTH.COMM.ZS',
    provider: 'World Bank',
    label: 'Cause of death, communicable & maternal/nutrition (% of total)',
    shortLabel: 'Communicable Death Share',
    category: 'Disease Burden & NCD',
    unit: '% of deaths',
    coverage: 'WHO Global Health Estimates via World Bank',
    methodNotes: 'Percentage of deaths due to infectious diseases and maternal/prenatal/nutritional conditions.',
    sourceUrl: 'https://data.worldbank.org/indicator/SH.DTH.COMM.ZS',
  },
  {
    id: 'SH.STA.MMRT',
    provider: 'World Bank',
    label: 'Maternal mortality ratio (per 100,000 live births)',
    shortLabel: 'Maternal Mortality',
    category: 'Maternal & Child Health',
    unit: 'per 100k',
    coverage: 'UN MMEIG estimates via World Bank',
    methodNotes: 'Modeled estimates of deaths from pregnancy-related causes per 100,000 live births.',
    sourceUrl: 'https://data.worldbank.org/indicator/SH.STA.MMRT',
  },
  {
    id: 'SP.DYN.IMRT.IN',
    provider: 'World Bank',
    label: 'Infant mortality rate (per 1,000 live births)',
    shortLabel: 'Infant Mortality',
    category: 'Mortality',
    unit: 'per 1k',
    coverage: 'UN IGME estimates via World Bank',
    methodNotes: 'Probability of dying between birth and age 1 per 1,000 live births.',
    sourceUrl: 'https://data.worldbank.org/indicator/SP.DYN.IMRT.IN',
  },
  {
    id: 'SH.DYN.MORT',
    provider: 'World Bank',
    label: 'Under-5 mortality rate (per 1,000 live births)',
    shortLabel: 'Under-5 Mortality',
    category: 'Mortality',
    unit: 'per 1k',
    coverage: 'UN IGME estimates via World Bank',
    methodNotes: 'Probability of dying before reaching age 5 per 1,000 live births.',
    sourceUrl: 'https://data.worldbank.org/indicator/SH.DYN.MORT',
  },
  {
    id: 'SH.MED.PHYS.ZS',
    provider: 'World Bank',
    label: 'Physicians (per 1,000 people)',
    shortLabel: 'Physicians / 1,000',
    category: 'Workforce & Access',
    unit: 'per 1k',
    coverage: 'WHO Global Health Workforce via World Bank',
    methodNotes: 'Includes generalist and specialist medical practitioners reported by member states.',
    sourceUrl: 'https://data.worldbank.org/indicator/SH.MED.PHYS.ZS',
  },
  {
    id: 'SH.XPD.CHEX.GD.ZS',
    provider: 'World Bank',
    label: 'Current health expenditure (% of GDP)',
    shortLabel: 'Health Spend (% GDP)',
    category: 'Workforce & Access',
    unit: '% GDP',
    coverage: 'WHO Global Health Expenditure DB via World Bank',
    methodNotes: 'Level of current health expenditure expressed as a percentage of GDP.',
    sourceUrl: 'https://data.worldbank.org/indicator/SH.XPD.CHEX.GD.ZS',
  },
  {
    id: 'SH.IMM.IDPT',
    provider: 'World Bank',
    label: 'Immunization, DPT (% of children ages 12–23 months)',
    shortLabel: 'DPT Immunization',
    category: 'Vaccination Coverage',
    unit: '%',
    coverage: 'WHO/UNICEF WUENIC via World Bank',
    methodNotes: 'Measures the percentage of children ages 12–23 months who received DPT vaccinations.',
    sourceUrl: 'https://data.worldbank.org/indicator/SH.IMM.IDPT',
  },
  {
    id: 'SH.IMM.MEAS',
    provider: 'World Bank',
    label: 'Immunization, measles (% of children ages 12–23 months)',
    shortLabel: 'Measles Immunization',
    category: 'Vaccination Coverage',
    unit: '%',
    coverage: 'WHO/UNICEF WUENIC via World Bank',
    methodNotes: 'Percentage of children receiving the first dose of measles-containing vaccine.',
    sourceUrl: 'https://data.worldbank.org/indicator/SH.IMM.MEAS',
  },
  {
    id: 'NCD_BMI_30A',
    provider: 'WHO GHO',
    label: 'Adult obesity prevalence, BMI ≥30 (%)',
    shortLabel: 'Obesity Prevalence',
    category: 'Disease Burden & NCD',
    unit: '%',
    coverage: 'WHO Global Health Observatory (ages 18+)',
    methodNotes: 'Age-standardized prevalence of obesity (both sexes) from WHO GHO OData API.',
    sourceUrl: 'https://www.who.int/data/gho/data/indicators/indicator-details/GHO/prevalence-of-obesity-among-adults-bmi-=-30-(age-standardized-estimate)-(-)',
  },
  {
    id: 'NCD_MORT3070',
    provider: 'WHO GHO',
    label: 'Premature NCD mortality probability (ages 30–70, %)',
    shortLabel: 'Cardio/NCD Mortality 30–70',
    category: 'Mortality',
    unit: '%',
    coverage: 'WHO Global Health Observatory',
    methodNotes: 'Probability of dying between ages 30 and 70 from cardiovascular disease, cancer, diabetes, or chronic respiratory disease.',
    sourceUrl: 'https://www.who.int/data/gho/data/indicators/indicator-details/GHO/probability-of-dying-between-exact-ages-30-and-70-from-any-of-cardiovascular-disease-cancer-diabetes-or-chronic-respiratory-(-)',
  },
];

export const FOCUS_COUNTRIES = [
  'WLD',
  'IND',
  'USA',
  'GBR',
  'CHN',
  'BRA',
  'NGA',
  'ZAF',
  'JPN',
  'DEU',
  'IDN',
  'AUS',
];

export const FOCUS_REGIONS = [
  'EAS', // East Asia & Pacific
  'ECS', // Europe & Central Asia
  'LCN', // Latin America & Caribbean
  'MEA', // Middle East & North Africa
  'NAC', // North America
  'SAS', // South Asia
  'SSF', // Sub-Saharan Africa
];

const CACHE_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

async function fetchJson(url: string, timeoutMs = 8000): Promise<unknown> {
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

async function fetchWorldBankIndicator(
  meta: GlobalIndicatorMeta,
  codes: string[],
): Promise<GlobalIndicatorSeries> {
  const retrievedAt = new Date().toISOString();
  const url = `https://api.worldbank.org/v2/country/${codes.join(';')}/indicator/${encodeURIComponent(
    meta.id,
  )}?format=json&per_page=100&mrv=1`;

  try {
    const raw = (await fetchJson(url)) as [
      { lastupdated?: string } | undefined,
      {
        country?: { id?: string; value?: string };
        countryiso3code?: string;
        date?: string;
        value?: number | null;
      }[] | undefined,
    ];
    const header = Array.isArray(raw) ? raw[0] : undefined;
    const rows = Array.isArray(raw) && Array.isArray(raw[1]) ? raw[1] : [];

    const points = rows
      .filter((r) => typeof r.value === 'number' && Number.isFinite(r.value))
      .map((r) => ({
        code: r.countryiso3code || r.country?.id || '',
        name: r.country?.value || r.countryiso3code || '',
        year: String(r.date || ''),
        value: Math.round((r.value as number) * 100) / 100,
      }))
      .sort((a, b) => b.value - a.value);

    const latestYear = points.reduce((acc, p) => (p.year > acc ? p.year : acc), '');

    return {
      indicatorId: meta.id,
      indicatorName: meta.label,
      category: meta.category,
      unit: meta.unit,
      source: 'World Bank Open Data API',
      sourceUrl: meta.sourceUrl,
      lastUpdated: header?.lastupdated || retrievedAt.slice(0, 10),
      retrievedAt,
      latestYear: latestYear || 'N/A',
      coverage: meta.coverage,
      methodNotes: meta.methodNotes,
      status: points.length > 0 ? 'live' : 'unavailable',
      points,
    };
  } catch (err) {
    return {
      indicatorId: meta.id,
      indicatorName: meta.label,
      category: meta.category,
      unit: meta.unit,
      source: 'World Bank Open Data API',
      sourceUrl: meta.sourceUrl,
      lastUpdated: 'Unavailable',
      retrievedAt,
      latestYear: 'N/A',
      coverage: meta.coverage,
      methodNotes: meta.methodNotes,
      status: 'unavailable',
      error: err instanceof Error ? err.message : 'Request failed',
      points: [],
    };
  }
}

const COUNTRY_NAME_MAP: Record<string, string> = {
  IND: 'India',
  USA: 'United States',
  GBR: 'United Kingdom',
  CHN: 'China',
  BRA: 'Brazil',
  NGA: 'Nigeria',
  ZAF: 'South Africa',
  JPN: 'Japan',
  DEU: 'Germany',
  IDN: 'Indonesia',
  AUS: 'Australia',
  GLOBAL: 'Global',
};

async function fetchWhoGhoIndicator(meta: GlobalIndicatorMeta): Promise<GlobalIndicatorSeries> {
  const retrievedAt = new Date().toISOString();
  const focusSet = new Set(FOCUS_COUNTRIES.filter((c) => c !== 'WLD'));
  const filterExpr = encodeURIComponent(
    `(${Array.from(focusSet)
      .map((c) => `SpatialDim eq '${c}'`)
      .join(' or ')})`,
  );
  const url = `https://ghoapi.azureedge.net/api/${encodeURIComponent(
    meta.id,
  )}?$filter=${filterExpr}&$orderby=TimeDim desc&$top=200`;

  try {
    const raw = (await fetchJson(url)) as {
      value?: {
        SpatialDim?: string;
        Dim1?: string;
        TimeDim?: number;
        NumericValue?: number | null;
      }[];
    };
    const rows = Array.isArray(raw?.value) ? raw.value : [];
    const byCountry = new Map<string, { code: string; name: string; year: string; value: number }>();

    for (const r of rows) {
      const code = r.SpatialDim || '';
      if (!focusSet.has(code)) continue;
      // Prefer combined sexes (SEX_BTSX / null)
      if (r.Dim1 && r.Dim1 !== 'SEX_BTSX' && r.Dim1 !== 'BTSX') continue;
      if (typeof r.NumericValue !== 'number' || !Number.isFinite(r.NumericValue)) continue;
      const year = String(r.TimeDim ?? '');
      const existing = byCountry.get(code);
      if (!existing || year > existing.year) {
        byCountry.set(code, {
          code,
          name: COUNTRY_NAME_MAP[code] || code,
          year,
          value: Math.round(r.NumericValue * 100) / 100,
        });
      }
    }

    const points = Array.from(byCountry.values()).sort((a, b) => b.value - a.value);
    const latestYear = points.reduce((acc, p) => (p.year > acc ? p.year : acc), '');

    return {
      indicatorId: meta.id,
      indicatorName: meta.label,
      category: meta.category,
      unit: meta.unit,
      source: 'WHO Global Health Observatory API',
      sourceUrl: meta.sourceUrl,
      lastUpdated: latestYear ? `${latestYear} release` : retrievedAt.slice(0, 10),
      retrievedAt,
      latestYear: latestYear || 'N/A',
      coverage: meta.coverage,
      methodNotes: meta.methodNotes,
      status: points.length > 0 ? 'live' : 'unavailable',
      points,
    };
  } catch (err) {
    return {
      indicatorId: meta.id,
      indicatorName: meta.label,
      category: meta.category,
      unit: meta.unit,
      source: 'WHO Global Health Observatory API',
      sourceUrl: meta.sourceUrl,
      lastUpdated: 'Unavailable',
      retrievedAt,
      latestYear: 'N/A',
      coverage: meta.coverage,
      methodNotes: meta.methodNotes,
      status: 'unavailable',
      error: err instanceof Error ? err.message : 'Request failed',
      points: [],
    };
  }
}

export async function loadGlobalHealthIntelligence(params: {
  cached: GlobalHealthCacheShape | null;
  forceRefresh?: boolean;
  onCacheUpdate: (next: GlobalHealthCacheShape) => void;
}): Promise<{
  data: GlobalHealthCacheShape;
  servedFrom: 'live' | 'cache' | 'stale_cache' | 'unavailable';
  catalog: GlobalIndicatorMeta[];
}> {
  const { cached, forceRefresh, onCacheUpdate } = params;
  const nowMs = Date.now();

  if (!forceRefresh && cached && cached.fetchedAtMs && nowMs - cached.fetchedAtMs < CACHE_TTL_MS) {
    return { data: cached, servedFrom: 'cache', catalog: GLOBAL_INDICATORS };
  }

  const countrySeries: GlobalIndicatorSeries[] = [];
  const regionalSeries: GlobalIndicatorSeries[] = [];

  const wbIndicators = GLOBAL_INDICATORS.filter((i) => i.provider === 'World Bank');
  const whoIndicators = GLOBAL_INDICATORS.filter((i) => i.provider === 'WHO GHO');

  const wbResults = await Promise.all(
    wbIndicators.map((meta) => fetchWorldBankIndicator(meta, FOCUS_COUNTRIES)),
  );
  const whoResults = await Promise.all(whoIndicators.map((meta) => fetchWhoGhoIndicator(meta)));

  countrySeries.push(...wbResults, ...whoResults);

  // Regional comparisons for key public health indicators
  const regionalTargets = [
    'SP.DYN.LE00.IN',
    'SH.STA.DIAB.ZS',
    'SH.DTH.NCOM.ZS',
    'SH.STA.MMRT',
    'SH.IMM.IDPT',
    'SH.MED.PHYS.ZS',
  ];
  const regResults = await Promise.all(
    wbIndicators
      .filter((m) => regionalTargets.includes(m.id))
      .map((meta) => fetchWorldBankIndicator(meta, FOCUS_REGIONS)),
  );
  regionalSeries.push(...regResults);

  const anyLive =
    countrySeries.some((s) => s.status === 'live') ||
    regionalSeries.some((s) => s.status === 'live');

  if (anyLive) {
    // Merge with previous cache for any single indicator that temporarily failed
    const prevById = new Map((cached?.indicators ?? []).map((i) => [i.indicatorId, i]));
    const mergedIndicators = countrySeries.map((fresh) => {
      if (fresh.status === 'live') return fresh;
      const prev = prevById.get(fresh.indicatorId);
      if (prev && prev.points.length > 0) {
        return { ...prev, status: 'cached' as const };
      }
      return fresh;
    });

    const nextCache: GlobalHealthCacheShape = {
      fetchedAtMs: nowMs,
      fetchedAt: new Date(nowMs).toISOString(),
      indicators: mergedIndicators,
      regionalIndicators: regionalSeries,
    };
    onCacheUpdate(nextCache);
    return { data: nextCache, servedFrom: 'live', catalog: GLOBAL_INDICATORS };
  }

  if (cached && cached.indicators.length > 0) {
    return {
      data: {
        ...cached,
        indicators: cached.indicators.map((i) => ({ ...i, status: 'cached' as const })),
      },
      servedFrom: 'stale_cache',
      catalog: GLOBAL_INDICATORS,
    };
  }

  const empty: GlobalHealthCacheShape = {
    fetchedAtMs: 0,
    fetchedAt: new Date(nowMs).toISOString(),
    indicators: countrySeries,
    regionalIndicators: regionalSeries,
  };
  return { data: empty, servedFrom: 'unavailable', catalog: GLOBAL_INDICATORS };
}

const trendCache = new Map<string, { fetchedAtMs: number; payload: IndicatorTrendResponse }>();

export interface IndicatorTrendResponse {
  indicatorId: string;
  indicatorName: string;
  unit: string;
  source: string;
  sourceUrl: string;
  lastUpdated: string;
  retrievedAt: string;
  methodNotes: string;
  status: 'live' | 'cached' | 'unavailable';
  error?: string;
  countries: string[];
  years: { year: string; [countryCode: string]: string | number | null }[];
}

export async function fetchGlobalIndicatorTrends(
  indicatorId: string,
  countryCodes: string[] = ['WLD', 'IND', 'USA', 'GBR', 'CHN', 'BRA'],
): Promise<IndicatorTrendResponse> {
  const meta = GLOBAL_INDICATORS.find((i) => i.id === indicatorId && i.provider === 'World Bank');
  if (!meta) {
    return {
      indicatorId,
      indicatorName: indicatorId,
      unit: '',
      source: 'World Bank Open Data API',
      sourceUrl: 'https://data.worldbank.org/',
      lastUpdated: 'Unavailable',
      retrievedAt: new Date().toISOString(),
      methodNotes: 'Historical multi-year trend queries are supported for World Bank indicators.',
      status: 'unavailable',
      error: 'Historical trend endpoint currently supports World Bank indicators.',
      countries: [],
      years: [],
    };
  }

  const safeCodes = countryCodes
    .map((c) => c.trim().toUpperCase())
    .filter((c) => /^[A-Z]{3}$/.test(c))
    .slice(0, 8);
  const codes = safeCodes.length > 0 ? safeCodes : ['WLD', 'IND', 'USA'];
  const cacheKey = `${meta.id}:${codes.sort().join(',')}`;
  const existing = trendCache.get(cacheKey);
  if (existing && Date.now() - existing.fetchedAtMs < CACHE_TTL_MS) {
    return { ...existing.payload, status: 'cached' };
  }

  const retrievedAt = new Date().toISOString();
  const url = `https://api.worldbank.org/v2/country/${codes.join(';')}/indicator/${encodeURIComponent(
    meta.id,
  )}?format=json&date=2000:2026&per_page=500`;

  try {
    const raw = (await fetchJson(url)) as [
      { lastupdated?: string } | undefined,
      {
        countryiso3code?: string;
        date?: string;
        value?: number | null;
      }[] | undefined,
    ];
    const header = Array.isArray(raw) ? raw[0] : undefined;
    const rows = Array.isArray(raw) && Array.isArray(raw[1]) ? raw[1] : [];

    const byYear = new Map<string, { year: string; [cc: string]: string | number | null }>();
    for (const r of rows) {
      const yr = String(r.date || '');
      const cc = r.countryiso3code || '';
      if (!yr || !cc) continue;
      if (typeof r.value !== 'number' || !Number.isFinite(r.value)) continue;
      const row = byYear.get(yr) ?? { year: yr };
      row[cc] = Math.round(r.value * 100) / 100;
      byYear.set(yr, row);
    }

    const years = Array.from(byYear.values()).sort((a, b) => a.year.localeCompare(b.year));
    const payload: IndicatorTrendResponse = {
      indicatorId: meta.id,
      indicatorName: meta.label,
      unit: meta.unit,
      source: 'World Bank Open Data API',
      sourceUrl: meta.sourceUrl,
      lastUpdated: header?.lastupdated || retrievedAt.slice(0, 10),
      retrievedAt,
      methodNotes: meta.methodNotes,
      status: years.length > 0 ? 'live' : 'unavailable',
      countries: codes,
      years,
    };
    if (years.length > 0) {
      trendCache.set(cacheKey, { fetchedAtMs: Date.now(), payload });
    }
    return payload;
  } catch (err) {
    return {
      indicatorId: meta.id,
      indicatorName: meta.label,
      unit: meta.unit,
      source: 'World Bank Open Data API',
      sourceUrl: meta.sourceUrl,
      lastUpdated: 'Unavailable',
      retrievedAt,
      methodNotes: meta.methodNotes,
      status: 'unavailable',
      error: err instanceof Error ? err.message : 'External API temporarily unreachable.',
      countries: codes,
      years: [],
    };
  }
}
