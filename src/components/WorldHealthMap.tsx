import { useMemo, useState } from 'react';
import { Globe2 } from 'lucide-react';

export interface WorldMapPoint {
  code: string;
  name: string;
  year: string;
  value: number;
}

interface WorldHealthMapProps {
  indicatorName: string;
  unit: string;
  source: string;
  points: WorldMapPoint[];
  selectedCode?: string | null;
  onSelectCountry?: (code: string) => void;
}

// Approximate equirectangular coordinates projected onto 860x420 viewBox
const COUNTRY_COORDS: Record<string, { lon: number; lat: number; label: string }> = {
  USA: { lon: -98.5, lat: 39.8, label: 'United States' },
  BRA: { lon: -51.9, lat: -14.2, label: 'Brazil' },
  GBR: { lon: -2.2, lat: 54.0, label: 'United Kingdom' },
  DEU: { lon: 10.4, lat: 51.2, label: 'Germany' },
  NGA: { lon: 8.7, lat: 9.1, label: 'Nigeria' },
  ZAF: { lon: 22.9, lat: -30.5, label: 'South Africa' },
  IND: { lon: 78.9, lat: 21.6, label: 'India' },
  CHN: { lon: 104.2, lat: 35.8, label: 'China' },
  IDN: { lon: 113.9, lat: -0.8, label: 'Indonesia' },
  JPN: { lon: 138.3, lat: 36.2, label: 'Japan' },
  AUS: { lon: 133.8, lat: -25.3, label: 'Australia' },
};

function project(lon: number, lat: number): { x: number; y: number } {
  const x = ((lon + 180) / 360) * 860;
  const y = ((90 - lat) / 180) * 420;
  return { x, y };
}

function colorForRatio(ratio: number): string {
  if (ratio >= 0.78) return '#285a4b'; // deep sage
  if (ratio >= 0.56) return '#2f6d73'; // muted teal
  if (ratio >= 0.34) return '#4b7aa6'; // pastel slate blue
  if (ratio >= 0.16) return '#c28b69'; // soft peach-terracotta
  return '#a8644f'; // warm clay
}

export function WorldHealthMap({
  indicatorName,
  unit,
  source,
  points,
  selectedCode,
  onSelectCountry,
}: WorldHealthMapProps) {
  const [hoveredCode, setHoveredCode] = useState<string | null>(null);

  const countryPoints = useMemo(() => points.filter((p) => p.code in COUNTRY_COORDS), [points]);
  const worldAvg = useMemo(() => points.find((p) => p.code === 'WLD') ?? null, [points]);

  const { minVal, maxVal } = useMemo(() => {
    if (countryPoints.length === 0) return { minVal: 0, maxVal: 1 };
    const vals = countryPoints.map((p) => p.value);
    return { minVal: Math.min(...vals), maxVal: Math.max(...vals) };
  }, [countryPoints]);

  const activeCode = hoveredCode ?? selectedCode ?? countryPoints[0]?.code ?? null;
  const activePoint =
    countryPoints.find((p) => p.code === activeCode) ??
    (activeCode === 'WLD' ? worldAvg : null) ??
    countryPoints[0] ??
    null;

  const span = maxVal - minVal || 1;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-[#23433a]">
          <Globe2 className="h-4 w-4 text-[#2f6d73]" />
          <span>Interactive Country Footprint — {indicatorName}</span>
        </div>
        {worldAvg && (
          <span className="rounded-lg border border-[#c3d9cc] bg-[#e3efe8] px-2.5 py-1 text-[12px] font-semibold text-[#214f41]">
            World ({worldAvg.year}): {worldAvg.value} {unit}
          </span>
        )}
      </div>

      <div className="relative overflow-hidden rounded-2xl border border-[#cfd8d3] bg-[#e5edf2]">
        <svg
          viewBox="0 0 860 420"
          className="h-auto w-full block"
          role="img"
          aria-label={`World healthcare map showing ${indicatorName}`}
        >
          {/* Subtle latitude / longitude graticule */}
          {[70, 140, 210, 280, 350].map((y) => (
            <line key={`lat-${y}`} x1="0" y1={y} x2="860" y2={y} stroke="#c8d5de" strokeWidth="0.7" strokeDasharray="4 4" />
          ))}
          {[143, 286, 430, 573, 716].map((x) => (
            <line key={`lon-${x}`} x1={x} y1="0" x2={x} y2="420" stroke="#c8d5de" strokeWidth="0.7" strokeDasharray="4 4" />
          ))}

          {/* Simplified stylized continent silhouettes (warm neutral land on pastel blue ocean) */}
          <g fill="#ece8de" stroke="#c8c5ba" strokeWidth="1.2" strokeLinejoin="round">
            {/* North America */}
            <path d="M52,64 L118,52 L176,42 L238,56 L262,88 L244,126 L218,148 L208,176 L186,192 L166,204 L152,184 L126,162 L102,134 L72,118 L50,86 Z" />
            {/* Greenland */}
            <path d="M276,28 L334,26 L348,54 L318,80 L282,66 Z" />
            {/* South America */}
            <path d="M204,204 L246,206 L290,236 L308,266 L284,308 L266,356 L244,380 L226,350 L214,296 L196,246 Z" />
            {/* Europe */}
            <path d="M398,74 L438,60 L488,68 L516,84 L506,118 L472,126 L444,138 L412,132 L396,108 Z" />
            {/* Africa */}
            <path d="M402,146 L458,142 L506,166 L526,206 L516,258 L484,316 L456,338 L434,302 L422,250 L396,206 L390,174 Z" />
            {/* Asia */}
            <path d="M506,74 L588,52 L678,56 L760,72 L784,104 L742,132 L714,166 L680,192 L646,216 L614,204 L594,228 L566,208 L544,174 L518,156 L502,124 Z" />
            {/* Japan */}
            <path d="M750,118 L764,114 L768,136 L752,146 Z" />
            {/* Maritime SE Asia / Indonesia */}
            <path d="M642,226 L688,232 L724,238 L718,248 L674,244 L638,238 Z" />
            {/* Australia */}
            <path d="M686,274 L748,268 L792,298 L786,342 L746,356 L700,342 L682,312 Z" />
            {/* New Zealand */}
            <path d="M812,348 L826,356 L816,374 L806,366 Z" />
          </g>

          {/* Interactive country data markers */}
          {countryPoints.map((pt) => {
            const coord = COUNTRY_COORDS[pt.code];
            if (!coord) return null;
            const pos = project(coord.lon, coord.lat);
            const ratio = Math.max(0, Math.min(1, (pt.value - minVal) / span));
            const radius = 9 + ratio * 11;
            const fill = colorForRatio(ratio);
            const isSelected = activeCode === pt.code;

            return (
              <g
                key={pt.code}
                transform={`translate(${pos.x}, ${pos.y})`}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredCode(pt.code)}
                onMouseLeave={() => setHoveredCode(null)}
                onClick={() => onSelectCountry?.(pt.code)}
              >
                {isSelected && (
                  <circle r={radius + 6} fill={fill} fillOpacity={0.22} stroke={fill} strokeWidth={1.5} />
                )}
                <circle r={radius} fill={fill} fillOpacity={0.88} stroke="#faf8f3" strokeWidth={2} />
                <text
                  y={3.5}
                  textAnchor="middle"
                  fill="#ffffff"
                  fontSize="8.5"
                  fontWeight="700"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {pt.code}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Selected / Hovered Country Readout + Pastel Scale Legend */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#d6d2c8] bg-[#f8f5ef] px-4 py-3">
        {activePoint ? (
          <div className="space-y-0.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[#53625d]">
              {activePoint.name} ({activePoint.code}) · Observation Year {activePoint.year}
            </div>
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="font-['Plus_Jakarta_Sans'] text-[20px] font-bold text-[#1f2c27]">
                {activePoint.value} {unit}
              </span>
              <span className="text-[12px] text-[#55645e]">Source: {source}</span>
            </div>
          </div>
        ) : (
          <div className="text-[13px] text-[#55645e]">
            No geographic observations available for this indicator right now.
          </div>
        )}

        <div className="flex items-center gap-2 text-[11px] text-[#4c5b56]">
          <span>Lower ({minVal})</span>
          <div className="flex overflow-hidden rounded-md border border-[#cfcbc2]">
            {['#a8644f', '#c28b69', '#4b7aa6', '#2f6d73', '#285a4b'].map((c) => (
              <span key={c} className="h-3 w-6" style={{ backgroundColor: c }} />
            ))}
          </div>
          <span>Higher ({maxVal})</span>
        </div>
      </div>
    </div>
  );
}
