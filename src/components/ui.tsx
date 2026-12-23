import type { ReactNode } from 'react';
import { badgeTone, dateInput } from './format';

export function Badge({ status, label }: { status: string; label?: string }) {
  return <span className={`badge ${badgeTone(status)}`}>{label ?? status}</span>;
}

export function StatCard({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="card">
      <div className="label">{label}</div>
      <div className="value">{value}</div>
    </div>
  );
}

export function AsyncState({
  loading,
  error,
  empty,
  emptyText = 'Мэдээлэл байхгүй',
  children,
}: {
  loading: boolean;
  error: string | null;
  empty?: boolean;
  emptyText?: string;
  children: ReactNode;
}) {
  if (loading) return <div className="state">Ачаалж байна...</div>;
  if (error) return <div className="state error">{error}</div>;
  if (empty) return <div className="state">{emptyText}</div>;
  return <>{children}</>;
}

export function Pager({
  skip,
  take,
  total,
  onChange,
}: {
  skip: number;
  take: number;
  total: number;
  onChange: (skip: number) => void;
}) {
  if (total <= take) return null;

  const page = Math.floor(skip / take) + 1;
  const pages = Math.ceil(total / take);

  return (
    <div className="toolbar" style={{ marginTop: 16, marginBottom: 0 }}>
      <span className="muted">Нийт {total}</span>
      <div className="spacer" />
      <button className="sm" disabled={skip === 0} onClick={() => onChange(Math.max(0, skip - take))}>
        ← Өмнөх
      </button>
      <span className="muted">{page} / {pages}</span>
      <button className="sm" disabled={skip + take >= total} onClick={() => onChange(skip + take)}>
        Дараах →
      </button>
    </div>
  );
}

/* ---------------- Огнооны хүрээ ---------------- */

export type RangePreset = 'today' | 'yesterday' | 'week' | 'month' | 'thisMonth' | 'lastMonth' | '';

/** Бэлэн сонголтыг from/to (YYYY-MM-DD, орон нутгийн өдөр) болгоно */
export function presetRange(p: RangePreset): { from: string; to: string } {
  const now = new Date();
  const d = (y: number, m: number, day: number) => dateInput(new Date(y, m, day));
  const today = dateInput(now);
  switch (p) {
    case 'today': return { from: today, to: today };
    case 'yesterday': { const y = d(now.getFullYear(), now.getMonth(), now.getDate() - 1); return { from: y, to: y }; }
    case 'week': return { from: d(now.getFullYear(), now.getMonth(), now.getDate() - 6), to: today };
    case 'month': return { from: d(now.getFullYear(), now.getMonth(), now.getDate() - 29), to: today };
    case 'thisMonth': return { from: d(now.getFullYear(), now.getMonth(), 1), to: today };
    case 'lastMonth': return { from: d(now.getFullYear(), now.getMonth() - 1, 1), to: d(now.getFullYear(), now.getMonth(), 0) };
    default: return { from: '', to: '' };
  }
}

const PRESETS: Array<[RangePreset, string]> = [
  ['today', 'Өнөөдөр'], ['yesterday', 'Өчигдөр'], ['week', '7 хоног'], ['month', '30 хоног'], ['thisMonth', 'Энэ сар'], ['lastMonth', 'Өмнөх сар'],
];

/**
 * Огнооны хүрээ сонгогч — бэлэн товчнууд + чөлөөт from/to. Бүх хуудсанд ижил харагдана.
 * `allowEmpty` бол "Бүгд" товч гарч хүрээг арилгана.
 */
export function DateRange({
  from, to, onChange, allowEmpty = false, compact = false,
}: {
  from: string; to: string; onChange: (r: { from: string; to: string }) => void; allowEmpty?: boolean; compact?: boolean;
}) {
  const active = PRESETS.find(([p]) => { const r = presetRange(p); return r.from === from && r.to === to; })?.[0]
    ?? (allowEmpty && !from && !to ? '' : null);
  const shown = compact ? PRESETS.filter(([p]) => ['today', 'week', 'month'].includes(p)) : PRESETS;
  return (
    <>
      <div className="tabs">
        {allowEmpty && <button className={active === '' ? 'active' : ''} onClick={() => onChange({ from: '', to: '' })}>Бүгд</button>}
        {shown.map(([p, label]) => (
          <button key={p} className={active === p ? 'active' : ''} onClick={() => onChange(presetRange(p))}>{label}</button>
        ))}
      </div>
      <input type="date" value={from} max={to || undefined} onChange={(e) => onChange({ from: e.target.value, to })} title="Эхлэх өдөр" />
      <span className="muted">—</span>
      <input type="date" value={to} min={from || undefined} onChange={(e) => onChange({ from, to: e.target.value })} title="Дуусах өдөр" />
    </>
  );
}

/** Хоёр харагдацын хооронд сэлгэх (ж: жолоочоор / жагсаалтаар) */
export function ViewToggle<T extends string>({ value, options, onChange }: { value: T; options: Array<[T, string]>; onChange: (v: T) => void }) {
  return (
    <div className="tabs">
      {options.map(([v, label]) => <button key={v} className={value === v ? 'active' : ''} onClick={() => onChange(v)}>{label}</button>)}
    </div>
  );
}
