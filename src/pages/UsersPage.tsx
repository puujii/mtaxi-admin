import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError, api, downloadFile } from '../api/client';
import { useAsync, useDebounced } from '../api/hooks';
import type { Feedback, Paged, User } from '../api/types';
import { AsyncState, Badge, Pager } from '../components/ui';
import { driverStatusLabel, dt, genderLabel, phone, ratingTagLabel, roleLabel } from '../components/format';

const TAKE = 25;
type Role = '' | 'PASSENGER' | 'DRIVER' | 'ADMIN';

export default function UsersPage() {
  const [params] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') ?? '');
  const q = useDebounced(query.trim());
  const [role, setRole] = useState<Role>((params.get('role') as Role) ?? '');
  const [active, setActive] = useState<'' | 'true' | 'false'>('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [skip, setSkip] = useState(0);
  const [saving, setSaving] = useState<string | null>(null);
  const [feedbackFor, setFeedbackFor] = useState<User | null>(null);

  useEffect(() => { setSkip(0); }, [q, role, active, from, to]);

  const users = useAsync(
    () => api.get<Paged<User>>('/admin/users', {
      q: q || undefined, role: role || undefined, active: active || undefined, from: from || undefined, to: to || undefined, take: TAKE, skip,
    }),
    [q, role, active, from, to, skip],
  );

  const remove = async (u: User) => {
    if (!window.confirm(`${u.name ?? phone(u.phone)} бүртгэлийг устгах уу?\n\nХувийн мэдээлэл арилж, нэвтрэх боломжгүй болно; аялалын түүх санхүүгийн баримт тул хадгалагдана. Буцаах боломжгүй.`)) return;
    setSaving(u.id);
    try {
      await api.delete(`/admin/users/${u.id}`);
      await users.reload();
    } catch (e) {
      alert(e instanceof ApiError ? e.message : 'Устгаж чадсангүй');
    } finally { setSaving(null); }
  };

  const exportCsv = () => downloadFile(`/admin/users/export.csv?${new URLSearchParams({ ...(role ? { role } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}) })}`, 'moriflex-users.csv');

  const toggleActive = async (u: User) => {
    const next = !u.isActive;
    const who = u.name ?? phone(u.phone);
    if (!window.confirm(next ? `${who} хэрэглэгчийн эрхийг нээх үү?` : `${who} хэрэглэгчийн эрхийг хаах уу? Апп-д нэвтэрч чадахгүй болно.`)) return;
    setSaving(u.id);
    try {
      await api.patch(`/admin/users/${u.id}/active`, { isActive: next });
      await users.reload();
    } finally {
      setSaving(null);
    }
  };

  return (
    <>
      <h1 className="page-title">Хэрэглэгч</h1>
      <p className="page-sub">
        Бүртгэлтэй хэрэглэгчид — эрх хаах, нээх
        {users.data ? ` · нийт ${users.data.total}` : ''}
      </p>

      <div className="toolbar">
        <div className="tabs">
          {([['', 'Бүгд'], ['PASSENGER', 'Зорчигч'], ['DRIVER', 'Жолооч'], ['ADMIN', 'Админ']] as const).map(([v, label]) => (
            <button key={v} className={role === v ? 'active' : ''} onClick={() => setRole(v)}>{label}</button>
          ))}
        </div>
        <select value={active} onChange={(e) => setActive(e.target.value as '' | 'true' | 'false')}>
          <option value="">Бүх төлөв</option>
          <option value="true">Идэвхтэй</option>
          <option value="false">Хаагдсан</option>
        </select>
        <input
          placeholder="Нэр эсвэл утас..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ minWidth: 220 }}
        />
        <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} title="Бүртгүүлсэн огноо — эхлэх" />
        <span className="muted">—</span>
        <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} title="Бүртгүүлсэн огноо — дуусах" />
        <div className="spacer" />
        <button className="sm" onClick={() => void exportCsv()}>CSV татах</button>
        <button onClick={() => void users.reload()}>Шинэчлэх</button>
      </div>

      <AsyncState
        loading={users.loading}
        error={users.error}
        empty={users.data?.items.length === 0}
        emptyText="Хэрэглэгч олдсонгүй"
      >
        <div className={`table-wrap ${users.refreshing ? 'dim' : ''}`}>
          <table>
            <thead>
              <tr>
                <th>Хэрэглэгч</th>
                <th>Эрх</th>
                <th>Хүйс</th>
                <th>Үнэлгээ</th>
                <th className="num">Аялал</th>
                <th>Бүртгүүлсэн</th>
                <th>Төлөв</th>
                <th>Үйлдэл</th>
              </tr>
            </thead>
            <tbody>
              {users.data?.items.map((u) => (
                <tr key={u.id}>
                  <td>
                    <div><strong>{u.name ?? 'Нэргүй'}</strong></div>
                    <div className="muted">{phone(u.phone)}{u.email ? ` · ${u.email}` : ''}{u.username ? ` · ${u.username}` : ''}</div>
                  </td>
                  <td className="nowrap">
                    {roleLabel[u.role] ?? u.role}
                    {u.driver && (
                      <div className="meta">
                        <Link className="link" to={`/drivers?driver=${u.driver.id}`}>
                          {driverStatusLabel[u.driver.status]} →
                        </Link>
                      </div>
                    )}
                  </td>
                  <td className="muted">{u.gender ? genderLabel[u.gender] : '—'}</td>
                  <td className="nowrap">
                    ⭐ {u.rating.toFixed(1)}
                    {u.ratingCount ? <span className="meta"> ({u.ratingCount})</span> : null}
                  </td>
                  <td className="num">
                    {u._count?.trips ?? 0}
                    {u.role === 'PASSENGER' && (u._count?.trips ?? 0) > 0 && (
                      <div className="meta"><Link className="link" to={`/trips?q=${u.phone}`}>харах →</Link></div>
                    )}
                  </td>
                  <td className="nowrap muted">{dt(u.createdAt)}</td>
                  <td>
                    <Badge status={u.isActive ? 'APPROVED' : 'SUSPENDED'} label={u.isActive ? 'Идэвхтэй' : 'Хаагдсан'} />
                  </td>
                  <td>
                    <div className="row">
                      <button className="sm" onClick={() => setFeedbackFor(u)} title="Хүлээн авсан үнэлгээнүүд">Үнэлгээ</button>
                      <button
                        className={u.isActive ? 'danger sm' : 'sm'}
                        disabled={saving === u.id || u.role === 'ADMIN'}
                        title={u.role === 'ADMIN' ? 'Админ эрхийг эндээс хаахгүй' : undefined}
                        onClick={() => void toggleActive(u)}
                      >
                        {u.isActive ? 'Хаах' : 'Нээх'}
                      </button>
                      {u.role !== 'ADMIN' && !u.phone.startsWith('deleted:') && (
                        <button className="danger sm" disabled={saving === u.id} onClick={() => void remove(u)} title="Бүртгэл устгах">✕</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager skip={skip} take={TAKE} total={users.data?.total ?? 0} onChange={setSkip} />
      </AsyncState>

      {feedbackFor && <FeedbackDrawer user={feedbackFor} onClose={() => setFeedbackFor(null)} />}
    </>
  );
}

/** Хэрэглэгчийн хүлээн авсан үнэлгээнүүд (жолооч → зорчигч эсвэл зорчигч → жолооч) */
export function FeedbackDrawer({ user, onClose }: { user: { id: string; name: string | null; phone: string }; onClose: () => void }) {
  const list = useAsync(() => api.get<{ items: Feedback[] }>(`/admin/users/${user.id}/feedback`), [user.id]);
  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer narrow" onClick={(e) => e.stopPropagation()}>
        <div className="toolbar">
          <strong style={{ fontSize: 18 }}>{user.name ?? 'Нэргүй'} — үнэлгээ</strong>
          <div className="spacer" />
          <button className="sm" onClick={onClose}>Хаах</button>
        </div>
        <AsyncState loading={list.loading} error={list.error} empty={list.data?.items.length === 0} emptyText="Үнэлгээ ирээгүй">
          <table>
            <thead><tr><th>Огноо</th><th>Од</th><th>Хэнээс</th><th>Тайлбар</th></tr></thead>
            <tbody>
              {list.data?.items.map((f) => (
                <tr key={f.id}>
                  <td className="nowrap muted">{dt(f.createdAt)}<div className="meta">{f.trip.code}</div></td>
                  <td className={`nowrap ${f.score < 4 ? 'neg' : 'pos'}`}>{'★'.repeat(f.score)}</td>
                  <td className="nowrap">{f.author.name ?? 'Нэргүй'}<div className="muted">{phone(f.author.phone)}</div></td>
                  <td>
                    {f.comment ?? <span className="muted">—</span>}
                    {f.tags.length > 0 && <div className="meta">{f.tags.map((t) => ratingTagLabel[t] ?? t).join(', ')}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </AsyncState>
      </div>
    </div>
  );
}
