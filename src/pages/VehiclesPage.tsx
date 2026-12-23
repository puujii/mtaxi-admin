import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, api } from '../api/client';
import { useAsync, useDebounced } from '../api/hooks';
import type { AdminVehicle, Paged } from '../api/types';
import { AsyncState, Badge, DateRange, Pager } from '../components/ui';
import { driverStatusLabel, dt, mnt, phone, vehicleClassLabel, VEHICLE_CLASSES } from '../components/format';
import { ClassCar } from '../components/ClassCar';
import VehicleClassReview, { pendingClasses } from '../components/VehicleClassReview';

const TAKE = 25;
const CLASSES = VEHICLE_CLASSES;

interface Stats {
  days: number;
  trips: { vehicleClass: string; trips: number; revenue: number }[];
  vehicles: { vehicleClass: string; count: number }[];
  /** Нийт машин ба нэг ч ангилал баталгаажаагүй машины тоо */
  all?: number;
  unapproved?: number;
}

type SortKey = 'created' | 'plate' | 'vehicle' | 'year' | 'driver' | 'trips' | 'status';
type SortDir = 'asc' | 'desc';
const DEFAULT_DIR: Record<SortKey, SortDir> = { created: 'desc', trips: 'desc', year: 'desc', plate: 'asc', vehicle: 'asc', driver: 'asc', status: 'asc' };

export default function VehiclesPage() {
  const [query, setQuery] = useState('');
  const q = useDebounced(query.trim());
  const [cls, setCls] = useState('');
  const [active, setActive] = useState<'' | 'true' | 'false'>('');
  /** Зөвхөн ангиллын баталгаажуулалт хүлээж буй машинууд */
  const [pendingOnly, setPendingOnly] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sort, setSort] = useState<SortKey>('created');
  const [dir, setDir] = useState<SortDir>('desc');
  const [skip, setSkip] = useState(0);
  const [edit, setEdit] = useState<AdminVehicle | null>(null);

  useEffect(() => { setSkip(0); }, [q, cls, active, from, to, pendingOnly, sort, dir]);

  const list = useAsync(
    () => api.get<Paged<AdminVehicle>>('/admin/vehicles', { q: q || undefined, vehicleClass: cls || undefined, active: active || undefined, pendingClasses: pendingOnly ? 'true' : undefined, from: from || undefined, to: to || undefined, sort, dir, take: TAKE, skip }),
    [q, cls, active, from, to, skip, pendingOnly, sort, dir],
  );
  const stats = useAsync(() => api.get<Stats>('/admin/vehicles/stats', { days: 30 }), []);

  const toggle = async (v: AdminVehicle) => {
    const msg = v.isActive ? `${v.plateNumber} машиныг хаах уу? Жолооч энэ машинаар ээлж эхлүүлж чадахгүй.` : `${v.plateNumber} машиныг нээх үү?`;
    if (!window.confirm(msg)) return;
    await api.patch(`/admin/vehicles/${v.id}`, { isActive: !v.isActive });
    await list.reload();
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

  const filtered = !!(q || cls || active || from || to || pendingOnly);
  const clearFilters = () => { setQuery(''); setCls(''); setActive(''); setFrom(''); setTo(''); setPendingOnly(false); };
  const reloadAll = () => { void list.reload(); void stats.reload(); };
  const pendingCount = list.data?.pendingClasses ?? 0;

  return (
    <>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div>
          <h1 className="page-title">Тээврийн хэрэгсэл</h1>
          <p className="page-sub">Бүртгэлтэй машинууд — ангилал батлах, засах, хаах. Ангиллын карт дээр дарж шүүнэ, баганын гарчиг дээр дарж эрэмбэлнэ</p>
        </div>
        <div className="spacer" />
        <button className="sm" onClick={reloadAll}>Шинэчлэх</button>
      </div>

      {/* Ангиллын картууд = шүүлтүүр: тухайн ангилалд баталгаажсан машины тоо + 30 хоногийн ашиглалт */}
      {stats.data && (
        <div className="class-cards">
          <button className={`class-card ${cls === '' ? 'active' : ''}`} onClick={() => setCls('')}>
            <span className="label">Бүх машин</span>
            <span className="value">{stats.data.all ?? list.data?.total ?? '…'}</span>
            <span className="meta">
              {(stats.data.unapproved ?? 0) > 0 ? <span className="neg">{stats.data.unapproved} баталгаажаагүй</span> : 'бүгд ангилалтай'}
            </span>
          </button>
          {CLASSES.map((c) => {
            const t = stats.data!.trips.find((x) => x.vehicleClass === c);
            const v = stats.data!.vehicles.find((x) => x.vehicleClass === c);
            const n = v?.count ?? 0;
            return (
              <button className={`class-card ${cls === c ? 'active' : ''} ${n === 0 ? 'empty' : ''}`} key={c} onClick={() => setCls(cls === c ? '' : c)}>
                <ClassCar code={c} width={56} className="corner" />
                <span className="label">{vehicleClassLabel[c]}</span>
                <span className="value">{n} <small>машин</small></span>
                <span className="meta">30 хоногт {t?.trips ?? 0} аялал · {mnt(t?.revenue ?? 0)}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="toolbar">
        <input placeholder="Улсын дугаар, марк, жолоочийн утас..." value={query} onChange={(e) => setQuery(e.target.value)} style={{ minWidth: 260, flex: '1 1 260px', maxWidth: 360 }} />
        <button
          className={`status-chip ${pendingOnly ? 'active' : ''} ${pendingCount > 0 ? 'warn' : ''}`}
          onClick={() => setPendingOnly(!pendingOnly)}
          title="Жолоочийн хүссэн ангилал оператороос шийдвэр хүлээж буй машинууд"
        >
          <i className="st-dot" />Ангилал батлах<span className="n">{pendingCount}</span>
        </button>
        <select value={active} onChange={(e) => setActive(e.target.value as '' | 'true' | 'false')}>
          <option value="">Бүх төлөв</option>
          <option value="true">Идэвхтэй</option>
          <option value="false">Хаасан</option>
        </select>
        <DateRange from={from} to={to} onChange={(r) => { setFrom(r.from); setTo(r.to); }} allowEmpty compact />
        {filtered && <button className="sm" onClick={clearFilters}>Шүүлтүүр арилгах</button>}
      </div>

      <AsyncState loading={list.loading} error={list.error} empty={list.data?.items.length === 0} emptyText={filtered ? 'Шүүлтүүрт таарах машин олдсонгүй' : 'Машин олдсонгүй'}>
        <div className={`table-wrap ${list.refreshing ? 'dim' : ''}`}>
          <table className="vehicles-table">
            <thead>
              <tr>
                {th('plate', 'Улсын дугаар')}
                {th('vehicle', 'Машин')}
                <th>Ангилал</th>
                {th('driver', 'Жолооч')}
                {th('trips', 'Аялал', 'num')}
                {th('status', 'Төлөв')}
                {th('created', 'Бүртгэсэн')}
                <th></th>
              </tr>
            </thead>
            <tbody>
              {list.data?.items.map((v) => {
                const approved = v.approvedClasses ?? [];
                const on = [v.vehicleClass, ...(v.extraClasses ?? [])].filter((c) => approved.includes(c));
                const pending = pendingClasses(v);
                return (
                  <tr key={v.id} className={`clickable ${!v.isActive ? 'vst-blocked' : pending.length > 0 || approved.length === 0 ? 'vst-pending' : ''}`} onClick={() => setEdit(v)}>
                    <td className="nowrap"><strong className="plate">{v.plateNumber}</strong></td>
                    <td>
                      <div className="nowrap">{v.make} {v.model}</div>
                      <div className="muted nowrap">{v.year} · {v.color}{v.seats ? ` · ${v.seats} суудал` : ''}</div>
                    </td>
                    <td>
                      {/* Баталгаажсан ангиллууд: жолоочийн одоо асаасан нь дүүрэн, унтраасан нь хүрээтэй */}
                      <div className="class-chips">
                        {approved.length === 0 && <span className="badge red">Баталгаажаагүй</span>}
                        {approved.map((c) => (
                          <span key={c} className={`class-chip ${on.includes(c) ? 'on' : ''}`} title={on.includes(c) ? 'Баталгаажсан, жолооч асаасан' : 'Баталгаажсан, жолооч унтраасан'}>
                            {vehicleClassLabel[c] ?? c}
                          </span>
                        ))}
                        {pending.map((c) => (
                          <span key={c} className="class-chip pending" title="Жолооч хүссэн — баталгаажуулалт хүлээж байна">
                            {vehicleClassLabel[c] ?? c}?
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="nowrap">
                      <Link className="link" to={`/drivers?driver=${v.driver.id}`} onClick={(e) => e.stopPropagation()}>{v.driver.user.name ?? 'Нэргүй'}</Link>
                      <div className="muted">
                        {phone(v.driver.user.phone)}
                        {v.driver.status !== 'APPROVED' && <> · <span className="warn-text">{driverStatusLabel[v.driver.status]}</span></>}
                      </div>
                    </td>
                    <td className="num">{v._count.trips}</td>
                    <td className="nowrap">{v.isActive ? <Badge status="APPROVED" label="Идэвхтэй" /> : <Badge status="SUSPENDED" label="Хаасан" />}</td>
                    <td className="nowrap muted">{dt(v.createdAt)}</td>
                    <td className="nowrap">
                      <button className={v.isActive ? 'danger sm' : 'sm'} onClick={(e) => { e.stopPropagation(); void toggle(v); }}>{v.isActive ? 'Хаах' : 'Нээх'}</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="meta" style={{ marginTop: 8 }}>
          Ангилал: <span className="class-chip on">дүүрэн</span> — баталгаажсан, жолооч асаасан · <span className="class-chip">хүрээтэй</span> — баталгаажсан ч жолооч унтраасан · <span className="class-chip pending">асуулттай?</span> — жолооч хүссэн, батлаагүй
        </div>
        <Pager skip={skip} take={TAKE} total={list.data?.total ?? 0} onChange={setSkip} />
      </AsyncState>

      {edit && <EditDrawer vehicle={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reloadAll(); }} />}
    </>
  );
}

function EditDrawer({ vehicle, onClose, onSaved }: { vehicle: AdminVehicle; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    plateNumber: vehicle.plateNumber, make: vehicle.make, model: vehicle.model, year: vehicle.year ?? 2015,
    color: vehicle.color, seats: vehicle.seats ?? 4,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setSaving(true); setError(null);
    try {
      await api.patch(`/admin/vehicles/${vehicle.id}`, { ...form, plateNumber: form.plateNumber.toUpperCase() });
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Хадгалж чадсангүй');
    } finally { setSaving(false); }
  };

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer narrow" onClick={(e) => e.stopPropagation()}>
        <div className="toolbar">
          <strong style={{ fontSize: 18 }}>{vehicle.plateNumber}</strong>
          <div className="spacer" />
          <button className="sm" onClick={onClose}>Хаах</button>
        </div>
        {/* Ангилал: жолоочийн хүсэлт → операторын баталгаа (доорх маягтаас тусдаа хадгалагдана) */}
        <div className="panel" style={{ marginBottom: 14 }}>
          <VehicleClassReview vehicle={vehicle} onSaved={onSaved} />
        </div>
        <div className="form">
          <label>Улсын дугаар<input value={form.plateNumber} onChange={(e) => setForm({ ...form, plateNumber: e.target.value })} /></label>
          <label>Марк<input value={form.make} onChange={(e) => setForm({ ...form, make: e.target.value })} /></label>
          <label>Загвар<input value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} /></label>
          <label>Он<input type="number" value={form.year} onChange={(e) => setForm({ ...form, year: Number(e.target.value) })} /></label>
          <label>Өнгө<input value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} /></label>
          <label>Суудал<input type="number" value={form.seats} onChange={(e) => setForm({ ...form, seats: Number(e.target.value) })} /></label>
          {error && <div className="state error" style={{ padding: 8 }}>{error}</div>}
          <button className="primary" disabled={saving} onClick={() => void save()}>{saving ? 'Хадгалж байна...' : 'Хадгалах'}</button>
        </div>
      </div>
    </div>
  );
}
