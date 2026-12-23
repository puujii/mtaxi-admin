import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError, api, downloadFile } from '../api/client';
import { useAsync, useDebounced } from '../api/hooks';
import type { Feedback, Paged, User } from '../api/types';
import { AsyncState, Badge, DateRange, Pager } from '../components/ui';
import { driverStatusLabel, dt, genderLabel, phone, ratingTagLabel, roleLabel } from '../components/format';

const TAKE = 25;
type Role = '' | 'PASSENGER' | 'DRIVER' | 'ADMIN';

type SortKey = 'created' | 'name' | 'role' | 'rating' | 'trips' | 'status';
type SortDir = 'asc' | 'desc';
const DEFAULT_DIR: Record<SortKey, SortDir> = { created: 'desc', trips: 'desc', rating: 'desc', name: 'asc', role: 'asc', status: 'asc' };
const ROLE_TABS: Exclude<Role, ''>[] = ['PASSENGER', 'DRIVER', 'ADMIN'];

export default function UsersPage() {
  const [params] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') ?? '');
  const q = useDebounced(query.trim());
  const [role, setRole] = useState<Role>((params.get('role') as Role) ?? '');
  const [blockedOnly, setBlockedOnly] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sort, setSort] = useState<SortKey>('created');
  const [dir, setDir] = useState<SortDir>('desc');
  const [skip, setSkip] = useState(0);
  const [saving, setSaving] = useState<string | null>(null);
  const [feedbackFor, setFeedbackFor] = useState<User | null>(null);

  useEffect(() => { setSkip(0); }, [q, role, blockedOnly, from, to, sort, dir]);

  const users = useAsync(
    () => api.get<Paged<User>>('/admin/users', {
      q: q || undefined, role: role || undefined, active: blockedOnly ? 'false' : undefined, from: from || undefined, to: to || undefined, sort, dir, take: TAKE, skip,
    }),
    [q, role, blockedOnly, from, to, sort, dir, skip],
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

  const sortBy = (key: SortKey) => {
    if (key === sort) setDir(dir === 'asc' ? 'desc' : 'asc');
    else { setSort(key); setDir(DEFAULT_DIR[key]); }
  };
  const th = (key: SortKey, label: string, className = '') => (
    <th
      className={`sortable ${sort === key ? 'sorted' : ''} ${className}`}
      onClick={() => sortBy(key)}
      title="Дарж эрэмбэлнэ"
      aria-sort={sort === key ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      {label}<span className="sort-arrow">{sort === key ? (dir === 'asc' ? '▲' : '▼') : '↕'}</span>
    </th>
  );

  const sum = users.data?.summary;
  const filtered = !!(q || role || blockedOnly || from || to);
  const clearFilters = () => { setQuery(''); setRole(''); setBlockedOnly(false); setFrom(''); setTo(''); };

  return (
    <>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div>
          <h1 className="page-title">Хэрэглэгч</h1>
          <p className="page-sub">Бүртгэлтэй хэрэглэгчид — эрх хаах, нээх, устгах. Баганын гарчиг дээр дарж эрэмбэлнэ</p>
        </div>
        <div className="spacer" />
        <button className="sm" onClick={() => void exportCsv()}>CSV татах</button>
        <button className="sm" onClick={() => void users.reload()}>Шинэчлэх</button>
      </div>

      {/* Эрхийн табууд тоотойгоо + эрх нь хаагдсан хэрэглэгчид */}
      <div className="status-tabs">
        <button className={role === '' ? 'active' : ''} onClick={() => setRole('')}>
          Бүгд<span className="n">{sum?.all ?? '…'}</span>
        </button>
        {ROLE_TABS.map((r) => (
          <button key={r} className={`${role === r ? 'active' : ''} role-${r.toLowerCase()}`} onClick={() => setRole(r)}>
            <i className="st-dot" />{roleLabel[r] ?? r}<span className="n">{sum?.byStatus[r] ?? 0}</span>
          </button>
        ))}
        <span className="status-sep" />
        <button className={`${blockedOnly ? 'active' : ''} role-blocked`} onClick={() => setBlockedOnly(!blockedOnly)} title="Эрх нь хаагдсан — апп-д нэвтэрч чадахгүй хэрэглэгчид">
          <i className="st-dot" />Эрх хаагдсан<span className="n">{sum?.blocked ?? 0}</span>
        </button>
      </div>

      <div className="toolbar">
        <input
          placeholder="Нэр, утас эсвэл и-мэйл..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ minWidth: 240, flex: '1 1 240px', maxWidth: 360 }}
        />
        <DateRange from={from} to={to} onChange={(r) => { setFrom(r.from); setTo(r.to); }} allowEmpty compact />
        {filtered && <button className="sm" onClick={clearFilters}>Шүүлтүүр арилгах</button>}
      </div>

      <AsyncState
        loading={users.loading}
        error={users.error}
        empty={users.data?.items.length === 0}
        emptyText={filtered ? 'Шүүлтүүрт таарах хэрэглэгч олдсонгүй' : 'Хэрэглэгч олдсонгүй'}
      >
        <div className={`table-wrap ${users.refreshing ? 'dim' : ''}`}>
          <table className="users-table">
            <thead>
              <tr>
                {th('name', 'Хэрэглэгч')}
                {th('role', 'Эрх')}
                <th>Хүйс</th>
                {th('rating', 'Үнэлгээ', 'num')}
                {th('trips', 'Аялал', 'num')}
                {th('created', 'Бүртгүүлсэн')}
                {th('status', 'Төлөв')}
                <th>Үйлдэл</th>
              </tr>
            </thead>
            <tbody>
              {users.data?.items.map((u) => {
                const deleted = u.phone.startsWith('deleted:');
                const trips = u._count?.trips ?? 0;
                return (
                  <tr key={u.id} className={u.isActive ? '' : 'ust-blocked'}>
                    <td>
                      <div><strong>{u.name ?? 'Нэргүй'}</strong></div>
                      <div className="muted">
                        {deleted ? 'устгагдсан бүртгэл' : phone(u.phone)}
                        {u.email ? ` · ${u.email}` : ''}{u.username ? ` · ${u.username}` : ''}
                      </div>
                    </td>
                    <td className="nowrap">
                      <span className={`role-tag role-${u.role.toLowerCase()}`}>{roleLabel[u.role] ?? u.role}</span>
                      {u.driver && (
                        <div className="meta" style={{ marginTop: 3 }}>
                          <Link className="link" to={`/drivers?driver=${u.driver.id}`}>
                            {driverStatusLabel[u.driver.status]} →
                          </Link>
                        </div>
                      )}
                    </td>
                    <td className="muted">{u.gender ? genderLabel[u.gender] : '—'}</td>
                    <td className="num nowrap">
                      {u.ratingCount
                        ? <><span className="star">★</span> {u.rating.toFixed(1)} <span className="meta">({u.ratingCount})</span></>
                        : <span className="muted" title="Үнэлгээ аваагүй — анхдагч 5.0">—</span>}
                    </td>
                    <td className="num">
                      {u.role === 'PASSENGER' && trips > 0
                        ? <Link className="link" to={`/trips?q=${u.phone}`} title="Аяллуудыг харах">{trips} →</Link>
                        : trips}
                    </td>
                    <td className="nowrap muted">{dt(u.createdAt)}</td>
                    <td className="nowrap">
                      <Badge status={u.isActive ? 'APPROVED' : 'SUSPENDED'} label={u.isActive ? 'Идэвхтэй' : 'Хаагдсан'} />
                    </td>
                    <td>
                      <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                        <button className="sm" onClick={() => setFeedbackFor(u)} title="Хүлээн авсан үнэлгээ, сэтгэгдлүүд">Үнэлгээ</button>
                        {u.role === 'ADMIN' ? (
                          <span className="meta" title="Админы эрхийг «Админ хэрэглэгч» хуудаснаас удирдана">Админ хуудаснаас</span>
                        ) : (
                          <>
                            <button className="sm" disabled={saving === u.id} onClick={() => void toggleActive(u)} title={u.isActive ? 'Апп-д нэвтрэх эрхийг хаах' : 'Нэвтрэх эрхийг сэргээх'}>
                              {u.isActive ? 'Эрх хаах' : 'Эрх нээх'}
                            </button>
                            {!deleted && (
                              <button className="danger sm" disabled={saving === u.id} onClick={() => void remove(u)} title="Бүртгэлийг бүрмөсөн устгах — буцаахгүй">Устгах</button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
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
