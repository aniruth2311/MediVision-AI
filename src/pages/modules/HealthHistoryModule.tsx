import React, { useEffect, useMemo, useState } from 'react';
import { ClipboardList, Download, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface HistoryItem {
  id: string;
  timestamp?: string;
  createdAt?: string;
  category: string;
  title: string;
  summary: string;
}

const CATEGORIES = ['all', 'preventive', 'assessment', 'consultation', 'fitness', 'nutrition', 'profile'];

function formatHistoryDate(item: HistoryItem): string {
  const raw = item.createdAt ?? item.timestamp;
  if (!raw) return '—';
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString();
}

export function HealthHistoryModule() {
  const { token } = useAuth();
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    fetch('/api/history', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { items?: HistoryItem[] } | null) => {
        if (d?.items) setItems(d.items);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [token]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      return item.title.toLowerCase().includes(q) || item.summary.toLowerCase().includes(q);
    });
  }, [items, category, search]);

  const exportCsv = () => {
    const rows = filtered.map((i) =>
      [i.createdAt ?? i.timestamp ?? '', i.category, i.title, i.summary]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(','),
    );
    const csv = ['Timestamp,Category,Title,Summary', ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `medivision-health-history-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-5">
        <div className="flex items-center gap-3">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#e3efe8] text-[#285a4b]">
            <ClipboardList className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-['Plus_Jakarta_Sans'] text-[18px] font-bold text-[#1f2c27]">
              Personal Health Timeline
            </h2>
            <p className="text-[13px] text-[#53625d]">
              {items.length} recorded event{items.length === 1 ? '' : 's'} across preventive plans, assessments, consultations, fitness, nutrition, and profile updates
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          disabled={filtered.length === 0}
          className="inline-flex items-center gap-2 rounded-xl border border-[#cfc9be] bg-[#efebe2] px-4 py-2 text-[13px] font-semibold text-[#293833] disabled:opacity-50"
        >
          <Download className="h-4 w-4" />
          Export CSV
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`rounded-xl px-3.5 py-1.5 text-[12px] font-semibold capitalize transition-colors ${
              category === cat
                ? 'bg-[#285a4b] text-white'
                : 'border border-[#d5d1c8] bg-[#f7f4ed] text-[#35443f] hover:bg-[#e9e5dc]'
            }`}
          >
            {cat}
          </button>
        ))}
        <div className="relative ml-auto min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64736e]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter entries..."
            className="w-full rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] py-1.5 pl-9 pr-3 text-[13px]"
          />
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-8 text-center text-[14px] text-[#55635e]">
          Loading timeline...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-8 text-center text-[14px] text-[#55635e]">
          No recorded entries match this filter yet. Run a health assessment, save an exercise or meal plan, or request a doctor consultation to build your timeline.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[#d7d3c9] bg-[#f8f5ef] p-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-[#e3efe8] px-2 py-0.5 text-[11px] font-semibold uppercase text-[#245646]">
                    {item.category}
                  </span>
                  <span className="font-['Plus_Jakarta_Sans'] text-[15px] font-bold text-[#1f2c27]">
                    {item.title}
                  </span>
                </div>
                <p className="text-[13px] text-[#4d5b56]">{item.summary}</p>
              </div>
              <span className="font-['IBM_Plex_Mono'] text-[12px] text-[#5e6c67]">
                {formatHistoryDate(item)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
