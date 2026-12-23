import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, api } from '../api/client';
import { useAsync, useDebounced } from '../api/hooks';
import type { Complaint, Paged } from '../api/types';
import { AsyncState, Badge, DateRange, Pager } from '../components/ui';
import { ago, complaintTypeLabel, dt, phone, roleLabel } from '../components/format';

const TAKE = 25;

type SortKey = 'created' | 'type' | 'status' | 'resolved';
type SortDir = 'asc' | 'desc';
const DEFAULT_DIR: Record<SortKey, SortDir> = { created: 'desc', resolved: 'desc', type: 'asc', status: 'asc' };
const TYPES = ['RATING', 'LOST_ITEM', 'CANCEL', 'OTHER'] as const;
const DAY = 86400_000;

export default function ComplaintsPage() {
  const [status, setStatus] = useState<'OPEN' | 'RESOLVED' | ''>('OPEN');
  const [type, setType] = useState('');
  const [query, setQuery] = useState('');
  const q = useDebounced(query.trim());
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sort, setSort] = useState<SortKey>('created');
  const [dir, setDir] = useState<SortDir>('desc');
  const [skip, setSkip] = useState(0);
  const [open, setOpen] = useState<Complaint | null>(null);

  useEffect(() => { setSkip(0); }, [status, type, q, from, to, sort, dir]);

  const list = useAsync(
    () => api.get<Paged<Complaint>>('/admin/complaints', { status: status || undefined, type: type || undefined, q: q || undefined, from: from || undefined, to: to || undefined, sort, dir, take: TAKE, skip }),
    [status, type, q, from, to, sort, dir, skip],
  );

  const sortBy = (key: SortKey) => {
    if (key === sort) setDir(dir === 'asc' ? 'desc' : 'asc');
    else { setSort(key); setDir(DEFAULT_DIR[key]); }
  };
  const th = (key: SortKey, label: string) => (
    <th
      className={`sortable ${sort === key ? 'sorted' : ''}`}
      onClick={() => sortBy(key)}
      title="Дарж эрэмбэлнэ"
      aria-sort={sort === key ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      {label}<span className="sort-arrow">{sort === key ? (dir === 'asc' ? '▲' : '▼') : '↕'}</span>
    </th>
  );

  const sum = list.data?.summary;
  // Анхдагч харагдац (Нээлттэй) нь шүүлтүүр биш — бусад нь идэвхтэй бол л "арилгах" гарна
  const filtered = !!(q || type || from || to);
  const clearFilters = () => { setQuery(''); setType(''); setFrom(''); setTo(''); };

  return (
    <>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div>
          <h1 className="page-title">Гомдол, санал</h1>
          <p className="page-sub">Муу үнэлгээ, мартсан эд зүйл, цуцлалтын гомдол — мөр дээр дарж уншаад шийдвэрлэнэ</p>
        </div>
        <div className="spacer" />
        <button className="sm" onClick={() => void list.reload()}>Шинэчлэх</button>
      </div>

      {/* Төлөвийн табууд тоотойгоо — хийх ажил (Нээлттэй) эхэнд */}
      <div className="status-tabs">
        <button className={`${status === 'OPEN' ? 'active' : ''} cst-open`} onClick={() => setStatus('OPEN')}>
          <i className="st-dot" />Нээлттэй<span className="n">{sum?.byStatus.OPEN ?? 0}</span>
        </button>
        <button className={`${status === 'RESOLVED' ? 'active' : ''} cst-resolved`} onClick={() => setStatus('RESOLVED')}>
          <i className="st-dot" />Шийдвэрлэсэн<span className="n">{sum?.byStatus.RESOLVED ?? 0}</span>
        </button>
        <button className={status === '' ? 'active' : ''} onClick={() => setStatus('')}>
          Бүгд<span className="n">{sum?.all ?? '…'}</span>
        </button>
        <span className="status-sep" />
        {/* Төрлөөр шүүх — тоо нь сонгосон төлөв дотор */}
        {TYPES.map((t) => (
          <button key={t} className={`${type === t ? 'active' : ''} ${(sum?.byType?.[t] ?? 0) === 0 && type !== t ? 'zero' : ''}`} onClick={() => setType(type === t ? '' : t)}>
            {complaintTypeLabel[t]}<span className="n">{sum?.byType?.[t] ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="toolbar">
        <input placeholder="Нэр, утас, аялалын код, агуулга..." value={query} onChange={(e) => setQuery(e.target.value)} style={{ minWidth: 260, flex: '1 1 260px', maxWidth: 380 }} />
        <DateRange from={from} to={to} onChange={(r) => { setFrom(r.from); setTo(r.to); }} allowEmpty compact />
        {filtered && <button className="sm" onClick={clearFilters}>Шүүлтүүр арилгах</button>}
      </div>

      <AsyncState
        loading={list.loading}
        error={list.error}
        empty={list.data?.items.length === 0}
        emptyText={filtered ? 'Шүүлтүүрт таарах гомдол олдсонгүй' : status === 'OPEN' ? 'Нээлттэй гомдол алга — бүгд шийдвэрлэгдсэн' : 'Гомдол байхгүй'}
      >
        <div className={`table-wrap ${list.refreshing ? 'dim' : ''}`}>
          <table className="complaints-table">
            <thead>
              <tr>
                {th('created', 'Ирсэн')}
                {th('type', 'Төрөл')}
                <th>Илгээсэн</th>
                <th>Хариуцагч</th>
                <th>Агуулга</th>
                <th>Аялал</th>
                {th('status', 'Төлөв')}
              </tr>
            </thead>
            <tbody>
              {list.data?.items.map((c) => {
                const isOpen = c.status === 'OPEN';
                const waitingDays = Math.floor((Date.now() - new Date(c.createdAt).getTime()) / DAY);
                // Нээлттэй гомдол 2 хоногоос удвал улаанаар — хариу хүлээж буй хэрэглэгч байгаа
                const late = isOpen && waitingDays >= 2;
                return (
                  <tr key={c.id} className={`clickable ${isOpen ? (late ? 'cst-late' : 'cst-open') : ''}`} onClick={() => setOpen(c)}>
                    <td className="nowrap">
                      <span className="muted">{dt(c.createdAt)}</span>
                      <div className={late ? 'meta neg' : 'meta'}>{isOpen ? `${ago(c.createdAt)} — хүлээж байна` : ago(c.createdAt)}</div>
                    </td>
                    <td className="nowrap"><span className={`ctype ctype-${c.type.toLowerCase()}`}>{complaintTypeLabel[c.type]}</span></td>
                    <td className="nowrap">{c.author.name ?? 'Нэргүй'}<div className="muted">{phone(c.author.phone)} · {roleLabel[c.author.role]}</div></td>
                    <td className="nowrap">
                      {c.target ? (
                        <>
                          {c.target.driver ? <Link className="link" to={`/drivers?driver=${c.target.driver.id}`} onClick={(e) => e.stopPropagation()}>{c.target.name ?? 'Нэргүй'}</Link> : (c.target.name ?? 'Нэргүй')}
                          <div className="muted">{phone(c.target.phone)} · {roleLabel[c.target.role]}</div>
                        </>
                      ) : <span className="muted">Платформ</span>}
                    </td>
                    <td style={{ minWidth: 220, maxWidth: 380 }}>
                      <div className="ellipsis" title={c.text}>{c.text}</div>
                      {c.resolution && <div className="meta ellipsis" title={c.resolution}>Шийдвэр: {c.resolution}</div>}
                    </td>
                    <td className="nowrap">{c.tripId ? <Link className="link" to={`/trips?trip=${c.tripId}`} onClick={(e) => e.stopPropagation()}>{c.tripCode}</Link> : <span className="muted">—</span>}</td>
                    <td className="nowrap">
                      {isOpen ? <Badge status="PENDING" label="Нээлттэй" /> : <Badge status="APPROVED" label="Шийдвэрлэсэн" />}
                      {c.resolvedAt && <div className="meta">{dt(c.resolvedAt)}</div>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pager skip={skip} take={TAKE} total={list.data?.total ?? 0} onChange={setSkip} />
      </AsyncState>

      {open && <ResolveDrawer complaint={open} onClose={() => setOpen(null)} onDone={() => { setOpen(null); void list.reload(); }} />}
    </>
  );
}

function ResolveDrawer({ complaint: c, onClose, onDone }: { complaint: Complaint; onClose: () => void; onDone: () => void }) {
  const [resolution, setResolution] = useState(c.resolution ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resolve = async () => {
    setSaving(true); setError(null);
    try {
      await api.patch(`/admin/complaints/${c.id}/resolve`, { resolution: resolution.trim() });
      onDone();
    } catch (e) { setError(e instanceof ApiError ? e.message : 'Хадгалж чадсангүй'); } finally { setSaving(false); }
  };

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer narrow" onClick={(e) => e.stopPropagation()}>
        <div className="toolbar">
          <strong style={{ fontSize: 18 }}>{complaintTypeLabel[c.type]}</strong>
          {c.status === 'OPEN' ? <Badge status="PENDING" label="Нээлттэй" /> : <Badge status="APPROVED" label="Шийдвэрлэсэн" />}
          <div className="spacer" />
          <button className="sm" onClick={onClose}>Хаах</button>
        </div>
        <div className="panel">
          <div className="meta">{dt(c.createdAt)} · {c.author.name ?? 'Нэргүй'} ({phone(c.author.phone)}) → {c.target ? `${c.target.name ?? 'Нэргүй'} (${phone(c.target.phone)})` : 'платформ'}</div>
          {c.tripId && <div style={{ marginTop: 6 }}><Link className="link" to={`/trips?trip=${c.tripId}`}>Аялал {c.tripCode} →</Link></div>}
          <p style={{ whiteSpace: 'pre-wrap', marginBottom: 0 }}>{c.text}</p>
        </div>
        {c.status === 'OPEN' ? (
          <div className="form">
            <label>Шийдвэр, авсан арга хэмжээ
              <textarea rows={4} value={resolution} onChange={(e) => setResolution(e.target.value)} placeholder="Ж: Жолоочид сануулга өгсөн. Эд зүйлийг зорчигчид буцаан өгсөн." />
            </label>
            {error && <div className="state error" style={{ padding: 8 }}>{error}</div>}
            <button className="primary" disabled={saving || resolution.trim().length < 2} onClick={() => void resolve()}>{saving ? 'Хадгалж байна...' : 'Шийдвэрлэсэн гэж тэмдэглэх'}</button>
          </div>
        ) : (
          <div className="panel"><div className="field-label">Шийдвэр</div><div style={{ whiteSpace: 'pre-wrap' }}>{c.resolution}</div><div className="meta">{dt(c.resolvedAt)}</div></div>
        )}
      </div>
    </div>
  );
}
