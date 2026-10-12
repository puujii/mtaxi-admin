import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, api } from '../api/client';
import { useAsync } from '../api/hooks';
import type { Complaint, Paged } from '../api/types';
import { AsyncState, Badge, Pager } from '../components/ui';
import { complaintTypeLabel, dt, phone, roleLabel } from '../components/format';

const TAKE = 25;

export default function ComplaintsPage() {
  const [status, setStatus] = useState<'OPEN' | 'RESOLVED' | ''>('OPEN');
  const [type, setType] = useState('');
  const [skip, setSkip] = useState(0);
  const [open, setOpen] = useState<Complaint | null>(null);

  useEffect(() => { setSkip(0); }, [status, type]);

  const list = useAsync(
    () => api.get<Paged<Complaint>>('/admin/complaints', { status: status || undefined, type: type || undefined, take: TAKE, skip }),
    [status, type, skip],
  );

  return (
    <>
      <h1 className="page-title">Гомдол, санал</h1>
      <p className="page-sub">Муу үнэлгээ, мартсан эд зүйл, цуцлалтын гомдол — хянаж шийдвэрлэнэ{list.data ? ` · ${list.data.total}` : ''}</p>

      <div className="toolbar">
        <div className="tabs">
          {([['OPEN', 'Нээлттэй'], ['RESOLVED', 'Шийдвэрлэсэн'], ['', 'Бүгд']] as const).map(([v, label]) => (
            <button key={v} className={status === v ? 'active' : ''} onClick={() => setStatus(v)}>{label}</button>
          ))}
        </div>
        <select value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">Бүх төрөл</option>
          {Object.entries(complaintTypeLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <div className="spacer" />
        <button onClick={() => void list.reload()}>Шинэчлэх</button>
      </div>

      <AsyncState loading={list.loading} error={list.error} empty={list.data?.items.length === 0} emptyText="Гомдол байхгүй">
        <div className={`table-wrap ${list.refreshing ? 'dim' : ''}`}>
          <table>
            <thead><tr><th>Огноо</th><th>Төрөл</th><th>Илгээсэн</th><th>Хариуцагч</th><th>Агуулга</th><th>Аялал</th><th>Төлөв</th></tr></thead>
            <tbody>
              {list.data?.items.map((c) => (
                <tr key={c.id} className="clickable" onClick={() => setOpen(c)}>
                  <td className="nowrap muted">{dt(c.createdAt)}</td>
                  <td className="nowrap"><Badge status={c.type === 'RATING' ? 'REJECTED' : 'NONE'} label={complaintTypeLabel[c.type]} /></td>
                  <td className="nowrap">{c.author.name ?? 'Нэргүй'}<div className="muted">{phone(c.author.phone)} · {roleLabel[c.author.role]}</div></td>
                  <td className="nowrap">
                    {c.target ? (
                      <>
                        {c.target.driver ? <Link className="link" to={`/drivers?driver=${c.target.driver.id}`} onClick={(e) => e.stopPropagation()}>{c.target.name ?? 'Нэргүй'}</Link> : (c.target.name ?? 'Нэргүй')}
                        <div className="muted">{phone(c.target.phone)} · {roleLabel[c.target.role]}</div>
                      </>
                    ) : <span className="muted">—</span>}
                  </td>
                  <td style={{ maxWidth: 360 }}><div className="ellipsis" title={c.text}>{c.text}</div>{c.resolution && <div className="meta ellipsis">↳ {c.resolution}</div>}</td>
                  <td className="nowrap">{c.tripId ? <Link className="link" to={`/trips?trip=${c.tripId}`} onClick={(e) => e.stopPropagation()}>{c.tripCode}</Link> : '—'}</td>
                  <td>{c.status === 'OPEN' ? <Badge status="PENDING" label="Нээлттэй" /> : <Badge status="APPROVED" label="Шийдвэрлэсэн" />}</td>
                </tr>
              ))}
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
