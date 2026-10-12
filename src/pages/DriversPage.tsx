import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ApiError, api, downloadFile } from '../api/client';
import { useAsync, useDebounced } from '../api/hooks';
import type { Driver, DriverStatus, Paged } from '../api/types';
import { AsyncState, Badge, Pager } from '../components/ui';
import DriverDrawer from '../components/DriverDrawer';
import { ago, driverStatusLabel, dt, mnt, phone, tierLabel, vehicleClassLabel } from '../components/format';

const TAKE = 25;

const DOC_SHORT: Record<string, string> = {
  DRIVER_LICENSE: 'Ү',
  VEHICLE_CERTIFICATE: 'Г',
  INSURANCE: 'Д',
  VEHICLE_PHOTO: 'З',
};
const DOC_TITLE: Record<string, string> = {
  DRIVER_LICENSE: 'Жолоочийн үнэмлэх',
  VEHICLE_CERTIFICATE: 'Тээврийн хэрэгслийн гэрчилгээ',
  INSURANCE: 'Даатгал',
  VEHICLE_PHOTO: 'Машины зураг',
};
const DOC_ORDER = ['DRIVER_LICENSE', 'VEHICLE_CERTIFICATE', 'INSURANCE', 'VEHICLE_PHOTO'];

export default function DriversPage() {
  // Хяналтын самбараас ?status=PENDING, ?driver=<id> гэж ирж болно
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState<DriverStatus | ''>((params.get('status') as DriverStatus) ?? '');
  const [query, setQuery] = useState(params.get('q') ?? '');
  const q = useDebounced(query.trim());
  const [skip, setSkip] = useState(0);
  const [open, setOpen] = useState<string | null>(params.get('driver'));
  const [adding, setAdding] = useState(false);

  useEffect(() => { setSkip(0); }, [q, status]);

  useEffect(() => {
    const next = new URLSearchParams(params);
    if (open) next.set('driver', open); else next.delete('driver');
    if (status) next.set('status', status); else next.delete('status');
    setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, status]);

  const drivers = useAsync(
    () => api.get<Paged<Driver>>('/admin/drivers', { status: status || undefined, q: q || undefined, take: TAKE, skip }),
    [status, q, skip],
  );

  return (
    <>
      <h1 className="page-title">Жолооч</h1>
      <p className="page-sub">
        Бүртгэл баталгаажуулах, түдгэлзүүлэх — мөр дээр дарж дэлгэрэнгүйг харна
        {drivers.data ? ` · нийт ${drivers.data.total}` : ''}
      </p>

      <div className="toolbar">
        <div className="tabs">
          {([['', 'Бүгд'], ['PENDING', 'Хянагдаж буй'], ['APPROVED', 'Баталгаажсан'], ['SUSPENDED', 'Түдгэлзүүлсэн'], ['REJECTED', 'Татгалзсан']] as const).map(([v, label]) => (
            <button key={v} className={status === v ? 'active' : ''} onClick={() => setStatus(v)}>{label}</button>
          ))}
        </div>
        <input
          placeholder="Нэр эсвэл утас..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ minWidth: 220 }}
        />
        <div className="spacer" />
        <button className="sm" onClick={() => void downloadFile(`/admin/drivers/export.csv${status ? `?status=${status}` : ''}`, 'moriflex-drivers.csv')}>CSV татах</button>
        <button className="primary" onClick={() => setAdding(true)}>+ Жолооч нэмэх</button>
        <button onClick={() => void drivers.reload()}>Шинэчлэх</button>
      </div>

      <AsyncState
        loading={drivers.loading}
        error={drivers.error}
        empty={drivers.data?.items.length === 0}
        emptyText="Жолооч олдсонгүй"
      >
        <div className={`table-wrap ${drivers.refreshing ? 'dim' : ''}`}>
          <table>
            <thead>
              <tr>
                <th>Жолооч</th>
                <th>Машин</th>
                <th>Баримт</th>
                <th>Гэрээ</th>
                <th className="num">Үлдэгдэл</th>
                <th className="num">Аялал</th>
                <th>Төлөв</th>
                <th>Бүртгүүлсэн</th>
              </tr>
            </thead>
            <tbody>
              {drivers.data?.items.map((d) => {
                const vehicle = d.vehicles[0];
                const docs = new Map<string, string>((d.documents ?? []).map((x) => [x.type, x.status]));
                const agreement = d.agreements?.[0];
                const blocked = d.balance < d.creditLimit;
                return (
                  <tr key={d.id} className="clickable" onClick={() => setOpen(d.id)}>
                    <td>
                      <div><strong>{d.user.name ?? 'Нэргүй'}</strong></div>
                      <div className="muted">{phone(d.user.phone)} · ⭐ {d.user.rating.toFixed(1)}</div>
                    </td>
                    <td>
                      {vehicle ? (
                        <>
                          <div>{vehicle.make} {vehicle.model}</div>
                          <div className="muted">
                            {vehicle.plateNumber} · {vehicleClassLabel[vehicle.vehicleClass] ?? vehicle.vehicleClass}
                          </div>
                        </>
                      ) : <span className="muted">—</span>}
                    </td>
                    <td>
                      <div className="doc-pills">
                        {DOC_ORDER.map((t) => (
                          <span
                            key={t}
                            className={`doc-pill ${docs.get(t) ?? ''}`}
                            title={`${DOC_TITLE[t]}: ${docs.get(t) === 'APPROVED' ? 'батлагдсан' : docs.get(t) === 'PENDING' ? 'хүлээгдэж буй' : docs.get(t) === 'REJECTED' ? 'татгалзсан' : 'илгээгээгүй'}`}
                          >
                            {DOC_SHORT[t]}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="nowrap">
                      {agreement ? (
                        <span title={dt(agreement.acceptedAt)}>v{agreement.version} ✓</span>
                      ) : <span className="muted">—</span>}
                    </td>
                    <td className={`num nowrap ${blocked ? 'neg' : d.balance < 0 ? 'warn-text' : ''}`}>
                      {mnt(d.balance)}
                      {blocked && <div className="meta">хязгаар хэтэрсэн</div>}
                    </td>
                    <td className="num">{d.totalTrips}</td>
                    <td>
                      <Badge status={d.status} label={driverStatusLabel[d.status]} />
                      {d.tier && d.tier !== 'SILVER' && (
                        <div style={{ marginTop: 4 }}><Badge status={d.tier === 'DIAMOND' ? 'APPROVED' : 'PENDING'} label={tierLabel[d.tier]} /></div>
                      )}
                      {d.availability !== 'OFFLINE' && (
                        <div style={{ marginTop: 4 }}>
                          <Badge status={d.availability} label={d.availability === 'ON_TRIP' ? 'Аялалд' : 'Онлайн'} />
                        </div>
                      )}
                    </td>
                    <td className="muted nowrap">
                      {dt(d.createdAt)}
                      {d.lastSeenAt && <div className="meta">идэвхтэй {ago(d.lastSeenAt)}</div>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pager skip={skip} take={TAKE} total={drivers.data?.total ?? 0} onChange={setSkip} />
      </AsyncState>

      {open && (
        <DriverDrawer driverId={open} onClose={() => setOpen(null)} onChanged={() => void drivers.reload()} />
      )}
      {adding && <AddDriverDrawer onClose={() => setAdding(false)} onCreated={(id) => { setAdding(false); setOpen(id); void drivers.reload(); }} />}
    </>
  );
}

/** Оператор гараар жолооч бүртгэх — жолооч утсаараа OTP-оор нэвтэрнэ */
function AddDriverDrawer({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const [f, setF] = useState({ phone: '', name: '', gender: 'MALE', licenseNumber: '', registerNumber: '', plateNumber: '', make: '', model: '', year: 2015, color: '', seats: 4, vehicleClass: 'ECONOMY', approve: true });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f, v: string | number | boolean) => setF({ ...f, [k]: v });
  const valid = /^\d{8}$/.test(f.phone) && f.name.trim().length >= 2 && f.licenseNumber.trim().length >= 3 && f.plateNumber.trim().length >= 4 && f.make && f.model && f.color;

  const submit = async () => {
    setSaving(true); setError(null);
    try {
      const d = await api.post<{ id: string }>('/admin/drivers', {
        phone: f.phone, name: f.name.trim(), gender: f.gender, licenseNumber: f.licenseNumber.trim(), registerNumber: f.registerNumber.trim() || undefined, approve: f.approve,
        vehicle: { plateNumber: f.plateNumber.trim().toUpperCase(), make: f.make.trim(), model: f.model.trim(), year: Number(f.year), color: f.color.trim(), seats: Number(f.seats), vehicleClass: f.vehicleClass },
      });
      onCreated(d.id);
    } catch (e) { setError(e instanceof ApiError ? e.message : 'Бүртгэж чадсангүй'); } finally { setSaving(false); }
  };

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer narrow" onClick={(e) => e.stopPropagation()}>
        <div className="toolbar"><strong style={{ fontSize: 18 }}>Жолооч нэмэх</strong><div className="spacer" /><button className="sm" onClick={onClose}>Хаах</button></div>
        <div className="form">
          <label>Утас (8 орон)<input value={f.phone} onChange={(e) => set('phone', e.target.value.replace(/\D/g, '').slice(0, 8))} /></label>
          <label>Нэр<input value={f.name} onChange={(e) => set('name', e.target.value)} /></label>
          <label>Хүйс<select value={f.gender} onChange={(e) => set('gender', e.target.value)}><option value="MALE">Эрэгтэй</option><option value="FEMALE">Эмэгтэй</option></select></label>
          <label>Жолооны үнэмлэхний дугаар<input value={f.licenseNumber} onChange={(e) => set('licenseNumber', e.target.value)} /></label>
          <label>Регистрийн дугаар (заавал биш)<input value={f.registerNumber} onChange={(e) => set('registerNumber', e.target.value)} /></label>
          <div className="field-label">Машин</div>
          <div className="kv-grid">
            <label>Улсын дугаар<input value={f.plateNumber} onChange={(e) => set('plateNumber', e.target.value)} /></label>
            <label>Ангилал<select value={f.vehicleClass} onChange={(e) => set('vehicleClass', e.target.value)}>{['ECONOMY', 'COMFORT', 'VAN'].map((c) => <option key={c} value={c}>{vehicleClassLabel[c]}</option>)}</select></label>
            <label>Марк<input value={f.make} onChange={(e) => set('make', e.target.value)} placeholder="Toyota" /></label>
            <label>Загвар<input value={f.model} onChange={(e) => set('model', e.target.value)} placeholder="Prius" /></label>
            <label>Он<input type="number" value={f.year} onChange={(e) => set('year', Number(e.target.value))} /></label>
            <label>Өнгө<input value={f.color} onChange={(e) => set('color', e.target.value)} /></label>
            <label>Суудал<input type="number" value={f.seats} onChange={(e) => set('seats', Number(e.target.value))} /></label>
          </div>
          <label className="row muted" style={{ flexDirection: 'row', gap: 8 }}><input type="checkbox" checked={f.approve} onChange={(e) => set('approve', e.target.checked)} />Шууд баталгаажуулах (баримт бичиггүйгээр)</label>
          {error && <div className="state error" style={{ padding: 8 }}>{error}</div>}
          <button className="primary" disabled={!valid || saving} onClick={() => void submit()}>{saving ? 'Бүртгэж байна...' : 'Бүртгэх'}</button>
        </div>
      </div>
    </div>
  );
}
