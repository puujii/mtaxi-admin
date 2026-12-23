import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { useAsync, useDebounced } from '../api/hooks';
import type { AuditList, AuditLog } from '../api/types';
import { AsyncState, DateRange, Pager } from '../components/ui';
import { ago, dt } from '../components/format';

const TAKE = 50;

type Kind = 'all' | 'auth' | 'action' | 'failed';
const KINDS: Array<[Kind, string, string]> = [
  ['all', 'Бүгд', ''],
  ['auth', 'Нэвтрэлт', 'au-auth'],
  ['action', 'Хийсэн үйлдэл', 'au-action'],
  ['failed', 'Амжилтгүй', 'au-failed'],
];

/** Бүртгэлийн мөрийн төрөл — өнгө, тэмдэгт */
const kindOf = (l: AuditLog): 'failed' | 'auth' | 'action' => (!l.ok ? 'failed' : l.section === 'auth' ? 'auth' : 'action');

/** Агуулгын утгыг нэг мөрөнд багтаах */
const short = (v: unknown): string => {
  if (v === null || v === undefined) return '—';
  if (typeof v === 'boolean') return v ? 'тийм' : 'үгүй';
  if (typeof v === 'object') return Array.isArray(v) ? (v.length ? v.map(short).join(', ') : '—') : '{…}';
  return String(v);
};

/** Хүснэгтийн мөрөнд агуулгын эхний хэдэн талбарыг харуулна */
function detailLine(detail: AuditLog['detail']): string {
  if (!detail || typeof detail !== 'object') return '';
  return Object.entries(detail).slice(0, 3).map(([k, v]) => `${k}: ${short(v)}`).join(' · ');
}

/** Хөтчийн мөрөөс хүн унших товч нэр («Chrome · macOS») */
function browserOf(ua: string | null): string {
  if (!ua) return '—';
  const b = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Бусад';
  const os = /Windows/.test(ua) ? 'Windows' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS X/.test(ua) ? 'macOS' : /Android/.test(ua) ? 'Android' : /Linux/.test(ua) ? 'Linux' : '';
  return os ? `${b} · ${os}` : b;
}

export default function AuditPage() {
  const [kind, setKind] = useState<Kind>('all');
  const [adminId, setAdminId] = useState('');
  const [section, setSection] = useState('');
  const [query, setQuery] = useState('');
  const q = useDebounced(query.trim());
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [skip, setSkip] = useState(0);
  const [open, setOpen] = useState<AuditLog | null>(null);

  useEffect(() => { setSkip(0); }, [kind, adminId, section, q, from, to]);

  const list = useAsync(
    () => api.get<AuditList>('/admin/audit', {
      kind, adminId: adminId || undefined, section: section || undefined, q: q || undefined,
      from: from || undefined, to: to || undefined, take: TAKE, skip,
    }),
    [kind, adminId, section, q, from, to, skip],
  );

  const d = list.data;
  const sectionLabel = (key: string) => d?.sections.find((s) => s.key === key)?.label ?? key;
  const filtered = !!(q || adminId || section || from || to);
  const clearFilters = () => { setQuery(''); setAdminId(''); setSection(''); setFrom(''); setTo(''); };
  const s = d?.summary;

  return (
    <>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div>
          <h1 className="page-title">Үйлдлийн лог</h1>
          <p className="page-sub">Самбарт хэн, хэзээ нэвтэрч, юу хийснийг харуулна. Бүртгэл автоматаар бичигддэг бөгөөд засах, устгах боломжгүй — мөр дээр дарж дэлгэрэнгүйг харна</p>
        </div>
        <div className="spacer" />
        <button className="sm" style={{ flex: 'none', whiteSpace: 'nowrap' }} onClick={() => void list.reload()}>Шинэчлэх</button>
      </div>

      <div className="cards" style={{ marginBottom: 16 }}>
        <div className="card">
          <div className="label">Өнөөдөр нэвтэрсэн</div>
          <div className="value">{s?.todayLogins ?? '…'}</div>
          <div className="meta">амжилттай нэвтрэлт</div>
        </div>
        <div className="card">
          <div className="label">Өнөөдрийн үйлдэл</div>
          <div className="value">{s?.todayActions ?? '…'}</div>
          <div className="meta">хадгалсан, өөрчилсөн, устгасан</div>
        </div>
        <button className={`card kpi-button ${kind === 'failed' ? 'active' : ''}`} onClick={() => setKind(kind === 'failed' ? 'all' : 'failed')} title="Дарж амжилтгүй оролдлогуудыг шүүнэ">
          <div className="label">Амжилтгүй нэвтрэлт</div>
          <div className={`value ${(s?.failedLogins7d ?? 0) > 0 ? 'neg' : ''}`}>{s?.failedLogins7d ?? '…'}</div>
          <div className="meta">сүүлийн 7 хоногт — буруу нэр, нууц үг</div>
        </button>
        <button className={`card kpi-button ${kind === 'failed' ? 'active' : ''}`} onClick={() => setKind(kind === 'failed' ? 'all' : 'failed')} title="Дарж амжилтгүй оролдлогуудыг шүүнэ">
          <div className="label">Эрхгүй оролдлого</div>
          <div className={`value ${(s?.denied7d ?? 0) > 0 ? 'neg' : ''}`}>{s?.denied7d ?? '…'}</div>
          <div className="meta">сүүлийн 7 хоногт — эрхгүй хэсэгт үйлдэл хийх гэсэн</div>
        </button>
      </div>

      <div className="status-tabs">
        {KINDS.map(([k, label, cls]) => (
          <button key={k} className={`${kind === k ? 'active' : ''} ${cls}`} onClick={() => setKind(k)}>
            {cls && <i className="st-dot" />}{label}<span className="n">{d?.counts[k] ?? '…'}</span>
          </button>
        ))}
      </div>

      <div className="toolbar">
        <input placeholder="Нэр, үйлдэл, хэн дээр, IP хаяг..." value={query} onChange={(e) => setQuery(e.target.value)} style={{ minWidth: 220, flex: '1 1 220px', maxWidth: 320 }} />
        <select value={adminId} onChange={(e) => setAdminId(e.target.value)} title="Админаар шүүх">
          <option value="">Бүх админ</option>
          {d?.admins.map((a) => <option key={a.id} value={a.id}>{a.name ? `${a.name} (${a.username ?? '—'})` : (a.username ?? a.id)}</option>)}
        </select>
        <select value={section} onChange={(e) => setSection(e.target.value)} title="Хэсгээр шүүх">
          <option value="">Бүх хэсэг</option>
          {d?.sections.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
        </select>
        <DateRange from={from} to={to} onChange={(r) => { setFrom(r.from); setTo(r.to); }} allowEmpty compact />
        {filtered && <button className="sm" onClick={clearFilters}>Шүүлтүүр арилгах</button>}
      </div>

      <AsyncState
        loading={list.loading}
        error={list.error}
        empty={d?.items.length === 0}
        emptyText={filtered || kind !== 'all' ? 'Шүүлтүүрт таарах бүртгэл олдсонгүй' : 'Бүртгэл хараахан алга — нэвтрэлт, үйлдэл хийгдмэгц энд гарна'}
      >
        <div className={`table-wrap ${list.refreshing ? 'dim' : ''}`}>
          <table className="audit-table">
            <thead>
              <tr><th>Хэзээ</th><th>Хэн</th><th>Үйлдэл</th><th>Хэн дээр / юу</th><th>Үр дүн</th><th>IP хаяг</th></tr>
            </thead>
            <tbody>
              {d?.items.map((l) => {
                const k = kindOf(l);
                const line = detailLine(l.detail);
                return (
                  <tr key={l.id} className={`clickable au-${k}`} onClick={() => setOpen(l)}>
                    <td className="nowrap"><span>{dt(l.createdAt)}</span><div className="meta">{ago(l.createdAt)}</div></td>
                    <td className="nowrap">
                      {l.name ?? (l.adminId ? 'Нэргүй' : <span className="muted">Тодорхойгүй</span>)}
                      <div className="muted">{l.username}</div>
                    </td>
                    <td>
                      <div className="au-label">{l.label}</div>
                      <span className="au-section">{sectionLabel(l.section)}</span>
                    </td>
                    <td style={{ minWidth: 180, maxWidth: 360 }}>
                      {l.target ? <div className="au-target">{l.target}</div> : !line && <span className="muted">—</span>}
                      {line && <div className="meta ellipsis" title={line}>{line}</div>}
                    </td>
                    <td className="nowrap">
                      <span className={`au-result ${k}`}>{l.ok ? 'Амжилттай' : l.section === 'auth' ? 'Нэвтэрч чадаагүй' : 'Эрхгүй'}</span>
                    </td>
                    <td className="nowrap muted mono">{l.ip ?? '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pager skip={skip} take={TAKE} total={d?.total ?? 0} onChange={setSkip} />
      </AsyncState>

      {open && <AuditDrawer log={open} sectionLabel={sectionLabel(open.section)} onClose={() => setOpen(null)} onSameAdmin={open.adminId ? () => { setAdminId(open.adminId!); setOpen(null); } : undefined} />}
    </>
  );
}

function AuditDrawer({ log: l, sectionLabel, onClose, onSameAdmin }: { log: AuditLog; sectionLabel: string; onClose: () => void; onSameAdmin?: () => void }) {
  const k = kindOf(l);
  const entries = l.detail && typeof l.detail === 'object' ? Object.entries(l.detail) : [];
  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer narrow" onClick={(e) => e.stopPropagation()}>
        <div className="toolbar">
          <strong style={{ fontSize: 18 }}>{l.label}</strong>
          <div className="spacer" />
          <button className="sm" onClick={onClose}>Хаах</button>
        </div>
        <div className="panel">
          <dl className="au-fields">
            <dt>Хэзээ</dt><dd>{dt(l.createdAt)} <span className="muted">· {ago(l.createdAt)}</span></dd>
            <dt>Хэн</dt>
            <dd>
              {l.name ?? (l.adminId ? 'Нэргүй' : 'Тодорхойгүй')} <span className="muted">· {l.username}</span>
              {!l.adminId && <div className="meta">Ийм нэртэй админ бүртгэлгүй — буруу нэрээр нэвтрэхийг оролдсон</div>}
            </dd>
            <dt>Хэсэг</dt><dd>{sectionLabel}</dd>
            <dt>Үр дүн</dt>
            <dd><span className={`au-result ${k}`}>{l.ok ? 'Амжилттай' : l.section === 'auth' ? 'Нэвтэрч чадаагүй' : 'Эрхгүй'}</span> <span className="muted">· хариуны код {l.status}</span></dd>
            {(l.target || l.targetId) && (<><dt>Хэн дээр / юу</dt><dd>{l.target ?? '—'}{l.targetId && <div className="meta mono">{l.targetId}</div>}</dd></>)}
            <dt>IP хаяг</dt><dd className="mono">{l.ip ?? '—'}</dd>
            <dt>Хөтөч</dt><dd>{browserOf(l.userAgent)}{l.userAgent && <div className="meta" style={{ wordBreak: 'break-word' }}>{l.userAgent}</div>}</dd>
            <dt>Хүсэлт</dt><dd className="mono">{l.method} {l.path}</dd>
          </dl>
        </div>

        {entries.length > 0 && (
          <div className="panel">
            <div className="field-label">Илгээсэн утгууд</div>
            <table className="au-detail">
              <tbody>
                {entries.map(([key, v]) => (
                  <tr key={key}>
                    <th>{key}</th>
                    <td>{typeof v === 'object' && v !== null ? <pre>{JSON.stringify(v, null, 2)}</pre> : short(v)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="meta" style={{ marginTop: 6 }}>Нууц үг, токен бүртгэлд хадгалагддаггүй (*** гэж харагдана); урт текст тайрагдана.</div>
          </div>
        )}

        {onSameAdmin && <button className="sm" onClick={onSameAdmin}>Энэ админы бүх бүртгэлийг харах</button>}
      </div>
    </div>
  );
}
