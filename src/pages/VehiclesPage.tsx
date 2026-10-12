import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, api } from '../api/client';
import { useAsync, useDebounced } from '../api/hooks';
import type { AdminVehicle, Paged } from '../api/types';
import { AsyncState, Badge, Pager } from '../components/ui';
import { driverStatusLabel, dt, mnt, phone, vehicleClassLabel } from '../components/format';

const TAKE = 25;
const CLASSES = ['ECONOMY', 'COMFORT', 'VAN'] as const;

interface Stats {
  days: number;
  trips: { vehicleClass: string; trips: number; revenue: number }[];
  vehicles: { vehicleClass: string; count: number }[];
}

export default function VehiclesPage() {
  const [query, setQuery] = useState('');
  const q = useDebounced(query.trim());
  const [cls, setCls] = useState('');
  const [active, setActive] = useState<'' | 'true' | 'false'>('');
  const [skip, setSkip] = useState(0);
  const [edit, setEdit] = useState<AdminVehicle | null>(null);

  useEffect(() => { setSkip(0); }, [q, cls, active]);

  const list = useAsync(
    () => api.get<Paged<AdminVehicle>>('/admin/vehicles', { q: q || undefined, vehicleClass: cls || undefined, active: active || undefined, take: TAKE, skip }),
    [q, cls, active, skip],
  );
  const stats = useAsync(() => api.get<Stats>('/admin/vehicles/stats', { days: 30 }), []);

  const toggle = async (v: AdminVehicle) => {
    const msg = v.isActive ? `${v.plateNumber} машиныг хаах уу? Жолооч энэ машинаар ээлж эхлүүлж чадахгүй.` : `${v.plateNumber} машиныг нээх үү?`;
    if (!window.confirm(msg)) return;
    await api.patch(`/admin/vehicles/${v.id}`, { isActive: !v.isActive });
    await list.reload();
  };

  return (
    <>
      <h1 className="page-title">Тээврийн хэрэгсэл</h1>
      <p className="page-sub">Бүртгэлтэй машинууд — засах, хаах; ангилал тус бүрийн ашиглалт{list.data ? ` · нийт ${list.data.total}` : ''}</p>

      {stats.data && (
        <div className="cards" style={{ marginBottom: 20 }}>
          {CLASSES.map((c) => {
            const t = stats.data!.trips.find((x) => x.vehicleClass === c);
            const v = stats.data!.vehicles.find((x) => x.vehicleClass === c);
            return (
              <div className="card" key={c}>
                <div className="label">{vehicleClassLabel[c]}</div>
                <div className="value">{v?.count ?? 0} <span className="meta">машин</span></div>
                <div className="meta">30 хоногт {t?.trips ?? 0} аялал · {mnt(t?.revenue ?? 0)}</div>
              </div>
            );
          })}
        </div>
      )}

      <div className="toolbar">
        <div className="tabs">
          {([['', 'Бүгд'], ...CLASSES.map((c) => [c, vehicleClassLabel[c]])] as [string, string][]).map(([v, label]) => (
            <button key={v} className={cls === v ? 'active' : ''} onClick={() => setCls(v)}>{label}</button>
          ))}
        </div>
        <select value={active} onChange={(e) => setActive(e.target.value as '' | 'true' | 'false')}>
          <option value="">Бүх төлөв</option>
          <option value="true">Идэвхтэй</option>
          <option value="false">Хаасан</option>
        </select>
        <input placeholder="Улсын дугаар, марк, жолоочийн утас..." value={query} onChange={(e) => setQuery(e.target.value)} style={{ minWidth: 260 }} />
        <div className="spacer" />
        <button onClick={() => void list.reload()}>Шинэчлэх</button>
      </div>

      <AsyncState loading={list.loading} error={list.error} empty={list.data?.items.length === 0} emptyText="Машин олдсонгүй">
        <div className={`table-wrap ${list.refreshing ? 'dim' : ''}`}>
          <table>
            <thead>
              <tr><th>Улсын дугаар</th><th>Машин</th><th>Ангилал</th><th>Жолооч</th><th className="num">Аялал</th><th>Төлөв</th><th>Бүртгэсэн</th><th></th></tr>
            </thead>
            <tbody>
              {list.data?.items.map((v) => (
                <tr key={v.id} className="clickable" onClick={() => setEdit(v)}>
                  <td className="nowrap"><strong>{v.plateNumber}</strong></td>
                  <td>{v.make} {v.model}<div className="muted">{v.year} · {v.color}{v.seats ? ` · ${v.seats} суудал` : ''}</div></td>
                  <td className="nowrap">
                    {vehicleClassLabel[v.vehicleClass] ?? v.vehicleClass}
                    {v.extraClasses.length > 0 && <div className="meta">+ {v.extraClasses.map((c) => vehicleClassLabel[c] ?? c).join(', ')}</div>}
                  </td>
                  <td className="nowrap">
                    <Link className="link" to={`/drivers?driver=${v.driver.id}`} onClick={(e) => e.stopPropagation()}>{v.driver.user.name ?? 'Нэргүй'}</Link>
                    <div className="muted">{phone(v.driver.user.phone)} · {driverStatusLabel[v.driver.status]}</div>
                  </td>
                  <td className="num">{v._count.trips}</td>
                  <td>{v.isActive ? <Badge status="APPROVED" label="Идэвхтэй" /> : <Badge status="SUSPENDED" label="Хаасан" />}</td>
                  <td className="nowrap muted">{dt(v.createdAt)}</td>
                  <td className="nowrap">
                    <button className={v.isActive ? 'danger sm' : 'sm'} onClick={(e) => { e.stopPropagation(); void toggle(v); }}>{v.isActive ? 'Хаах' : 'Нээх'}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager skip={skip} take={TAKE} total={list.data?.total ?? 0} onChange={setSkip} />
      </AsyncState>

      {edit && <EditDrawer vehicle={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); void list.reload(); }} />}
    </>
  );
}

function EditDrawer({ vehicle, onClose, onSaved }: { vehicle: AdminVehicle; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    plateNumber: vehicle.plateNumber, make: vehicle.make, model: vehicle.model, year: vehicle.year ?? 2015,
    color: vehicle.color, seats: vehicle.seats ?? 4, vehicleClass: vehicle.vehicleClass, extraClasses: vehicle.extraClasses,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setSaving(true); setError(null);
    try {
      await api.patch(`/admin/vehicles/${vehicle.id}`, { ...form, plateNumber: form.plateNumber.toUpperCase(), extraClasses: form.extraClasses.filter((c) => c !== form.vehicleClass) });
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
        <div className="form">
          <label>Улсын дугаар<input value={form.plateNumber} onChange={(e) => setForm({ ...form, plateNumber: e.target.value })} /></label>
          <label>Марк<input value={form.make} onChange={(e) => setForm({ ...form, make: e.target.value })} /></label>
          <label>Загвар<input value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} /></label>
          <label>Он<input type="number" value={form.year} onChange={(e) => setForm({ ...form, year: Number(e.target.value) })} /></label>
          <label>Өнгө<input value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} /></label>
          <label>Суудал<input type="number" value={form.seats} onChange={(e) => setForm({ ...form, seats: Number(e.target.value) })} /></label>
          <label>Үндсэн ангилал
            <select value={form.vehicleClass} onChange={(e) => setForm({ ...form, vehicleClass: e.target.value })}>
              {CLASSES.map((c) => <option key={c} value={c}>{vehicleClassLabel[c]}</option>)}
            </select>
          </label>
          <div>
            <div className="field-label">Нэмэлт ангилал (энэ машин мөн үйлчилнэ)</div>
            <div className="row">
              {CLASSES.filter((c) => c !== form.vehicleClass).map((c) => (
                <label key={c} className="row muted" style={{ gap: 6 }}>
                  <input type="checkbox" checked={form.extraClasses.includes(c)} onChange={(e) => setForm({ ...form, extraClasses: e.target.checked ? [...form.extraClasses, c] : form.extraClasses.filter((x) => x !== c) })} />
                  {vehicleClassLabel[c]}
                </label>
              ))}
            </div>
          </div>
          {error && <div className="state error" style={{ padding: 8 }}>{error}</div>}
          <button className="primary" disabled={saving} onClick={() => void save()}>{saving ? 'Хадгалж байна...' : 'Хадгалах'}</button>
        </div>
      </div>
    </div>
  );
}
