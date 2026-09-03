import type { ReactNode } from 'react';
import { badgeTone } from './format';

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
