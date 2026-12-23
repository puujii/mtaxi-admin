import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ApiError, api, downloadFile } from '../api/client';
import { useAsync, useDebounced } from '../api/hooks';
import type { Driver, DriverStatus, Paged } from '../api/types';
import { AsyncState, Badge, DateRange, Pager } from '../components/ui';
import DriverDrawer from '../components/DriverDrawer';
import { ago, driverStatusLabel, dt, mnt, phone, tierLabel, vehicleClassLabel, VEHICLE_CLASSES } from '../components/format';
import { pendingClasses } from '../components/VehicleClassReview';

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

type SortKey = 'created' | 'name' | 'balance' | 'trips' | 'rating' | 'status' | 'active';
type SortDir = 'asc' | 'desc';
/** Багана анх сонгоход: тоо, огноо ихээс бага руу; нэр, төлөв А-аас. Үлдэгдэл: өртэй нь эхэндээ. */
const DEFAULT_DIR: Record<SortKey, SortDir> = { created: 'desc', active: 'desc', trips: 'desc', rating: 'desc', balance: 'asc', name: 'asc', status: 'asc' };
const STATUS_TABS: DriverStatus[] = ['PENDING', 'APPROVED', 'SUSPENDED', 'REJECTED'];

/** Нэг төрлийн баримтын (хэд хэдэн талтай) нэгдсэн төлөв: татгалзсан > хүлээгдэж буй > батлагдсан */
function docStatuses(documents: { type: string; status: string }[] | undefined): Map<string, string> {
  const out = new Map<string, string>();
  const rank: Record<string, number> = { REJECTED: 3, PENDING: 2, APPROVED: 1 };
  for (const d of documents ?? []) {
    const cur = out.get(d.type);
    if (!cur || (rank[d.status] ?? 0) > (rank[cur] ?? 0)) out.set(d.type, d.status);
  }
  return out;
}

export default function DriversPage() {
  // Хяналтын самбараас ?status=PENDING, ?driver=<id> гэж ирж болно
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState<DriverStatus | ''>((params.get('status') as DriverStatus) ?? '');
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [query, setQuery] = useState(params.get('q') ?? '');
  const q = useDebounced(query.trim());
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sort, setSort] = useState<SortKey>((params.get('sort') as SortKey) || 'created');
  const [dir, setDir] = useState<SortDir>((params.get('dir') as SortDir) || 'desc');
  const [skip, setSkip] = useState(0);
  const [open, setOpen] = useState<string | null>(params.get('driver'));
  const [adding, setAdding] = useState(false);

  useEffect(() => { setSkip(0); }, [q, status, onlineOnly, from, to, sort, dir]);

  useEffect(() => {
    const next = new URLSearchParams(params);
    if (open) next.set('driver', open); else next.delete('driver');
    if (status) next.set('status', status); else next.delete('status');
    if (sort !== 'created' || dir !== 'desc') { next.set('sort', sort); next.set('dir', dir); } else { next.delete('sort'); next.delete('dir'); }
    setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, status, sort, dir]);

  const drivers = useAsync(
    () => api.get<Paged<Driver>>('/admin/drivers', {
      status: status || undefined, online: onlineOnly ? 'true' : undefined, q: q || undefined,
      from: from || undefined, to: to || undefined, sort, dir, take: TAKE, skip,
    }),
    [status, onlineOnly, q, from, to, sort, dir, skip],
  );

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

  const sum = drivers.data?.summary;
  const filtered = !!(q || from || to || status || onlineOnly);
  const clearFilters = () => { setQuery(''); setFrom(''); setTo(''); setStatus(''); setOnlineOnly(false); };

  return (
    <>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div>
          <h1 className="page-title">Жолооч</h1>
          <p className="page-sub">Бүртгэл баталгаажуулах, түдгэлзүүлэх — мөр дээр дарж дэлгэрэнгүйг, баганын гарчиг дээр дарж эрэмбэлнэ</p>
        </div>
        <div className="spacer" />
        <button className="sm" onClick={() => void downloadFile(`/admin/drivers/export.csv?${new URLSearchParams({ ...(status ? { status } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}) })}`, 'moriflex-drivers.csv')}>CSV татах</button>
        <button className="sm" onClick={() => void drivers.reload()}>Шинэчлэх</button>
        <button className="primary sm" onClick={() => setAdding(true)}>+ Жолооч нэмэх</button>
      </div>

      {/* Төлөвийн табууд тоотойгоо + одоо онлайн байгаа нь */}
      <div className="status-tabs">
        <button className={status === '' ? 'active' : ''} onClick={() => setStatus('')}>
          Бүгд<span className="n">{sum?.all ?? '…'}</span>
        </button>
        {STATUS_TABS.map((st) => (
          <button key={st} className={`${status === st ? 'active' : ''} dst-${st.toLowerCase()}`} onClick={() => setStatus(st)}>
            <i className="st-dot" />{driverStatusLabel[st]}<span className="n">{sum?.byStatus[st] ?? 0}</span>
          </button>
        ))}
        <span className="status-sep" />
        <button className={`${onlineOnly ? 'active' : ''} dst-online`} onClick={() => setOnlineOnly(!onlineOnly)} title="Одоо онлайн эсвэл аялалд буй жолооч">
          <i className="st-dot" />Одоо онлайн<span className="n">{sum?.online ?? 0}</span>
        </button>
      </div>

      <div className="toolbar">
        <input
          placeholder="Нэр эсвэл утас..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ minWidth: 240, flex: '1 1 240px', maxWidth: 360 }}
        />
        <DateRange from={from} to={to} onChange={(r) => { setFrom(r.from); setTo(r.to); }} allowEmpty compact />
        {filtered && <button className="sm" onClick={clearFilters}>Шүүлтүүр арилгах</button>}
      </div>

      <AsyncState
        loading={drivers.loading}
        error={drivers.error}
        empty={drivers.data?.items.length === 0}
        emptyText={filtered ? 'Шүүлтүүрт таарах жолооч олдсонгүй' : 'Жолооч олдсонгүй'}
      >
        <div className={`table-wrap ${drivers.refreshing ? 'dim' : ''}`}>
          <table className="drivers-table">
            <thead>
              <tr>
                {th('name', 'Жолооч')}
                <th>Машин · ангилал</th>
                <th>Баримт</th>
                <th>Гэрээ</th>
                {th('balance', 'Үлдэгдэл', 'num')}
                {th('trips', 'Аялал', 'num')}
                {th('rating', 'Үнэлгээ', 'num')}
                {th('status', 'Төлөв')}
                {th('active', 'Сүүлд идэвхтэй')}
                {th('created', 'Бүртгүүлсэн')}
              </tr>
            </thead>
            <tbody>
              {drivers.data?.items.map((d) => {
                const vehicle = d.vehicles[0];
                const docs = docStatuses(d.documents);
                const docPending = DOC_ORDER.filter((t) => docs.get(t) === 'PENDING').length;
                const docRejected = DOC_ORDER.filter((t) => docs.get(t) === 'REJECTED').length;
                const docMissing = DOC_ORDER.filter((t) => !docs.has(t)).length;
                const agreement = d.agreements?.[0];
                const blocked = d.balance < d.creditLimit;
                const approved = vehicle?.approvedClasses ?? [];
                const classPending = vehicle ? pendingClasses(vehicle) : [];
                return (
                  <tr key={d.id} className={`clickable dst-${d.status.toLowerCase()}`} onClick={() => setOpen(d.id)}>
                    <td>
                      <div className="nowrap">
                        {d.availability !== 'OFFLINE' && (
                          <span className={`dot ${d.availability === 'ON_TRIP' ? 'amber' : 'ok'}`} title={d.availability === 'ON_TRIP' ? 'Аялалд яваа' : 'Онлайн'} />
                        )}
                        <strong>{d.user.name ?? 'Нэргүй'}</strong>
                      </div>
                      <div className="muted nowrap">{phone(d.user.phone)}</div>
                    </td>
                    <td>
                      {vehicle ? (
                        <>
                          <div className="nowrap">{vehicle.make} {vehicle.model} <span className="muted">· {vehicle.plateNumber}</span></div>
                          <div className="muted">
                            {approved.length > 0
                              ? approved.map((c) => vehicleClassLabel[c] ?? c).join(', ')
                              : <span className="badge red">Ангилал баталгаажаагүй</span>}
                            {classPending.length > 0 && <> <span className="badge amber" title={classPending.map((c) => vehicleClassLabel[c] ?? c).join(', ')}>+{classPending.length} хүссэн</span></>}
                          </div>
                        </>
                      ) : <span className="muted">Машингүй</span>}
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
                      {/* Үсгэн тэмдгийг тайлж хэлнэ: юу дутуу, юу хянах вэ */}
                      <div className={`meta ${docRejected ? 'neg' : docPending ? 'warn-text' : ''}`} style={{ marginTop: 3 }}>
                        {docRejected > 0 ? `${docRejected} татгалзсан`
                          : docPending > 0 ? `${docPending} хянах`
                            : docMissing === DOC_ORDER.length ? 'илгээгээгүй'
                              : docMissing > 0 ? `${docMissing} дутуу`
                                : 'бүрэн'}
                      </div>
                    </td>
                    <td className="nowrap">
                      {agreement ? (
                        <span className="pos" title={`Зөвшөөрсөн: ${dt(agreement.acceptedAt)}`}>v{agreement.version} ✓</span>
                      ) : <span className="muted">—</span>}
                    </td>
                    <td className={`num nowrap ${blocked ? 'neg' : d.balance < 0 ? 'warn-text' : ''}`}>
                      {mnt(d.balance)}
                      {blocked && <div className="meta neg">хязгаар хэтэрсэн</div>}
                    </td>
                    <td className="num">{d.totalTrips}</td>
                    <td className="num nowrap"><span className="star">★</span> {d.user.rating.toFixed(1)}</td>
                    <td className="nowrap">
                      <Badge status={d.status} label={driverStatusLabel[d.status]} />
                      {d.tier && d.tier !== 'SILVER' && (
                        <> <Badge status={d.tier === 'DIAMOND' ? 'APPROVED' : 'PENDING'} label={tierLabel[d.tier]} /></>
                      )}
                    </td>
                    <td className="muted nowrap">{d.lastSeenAt ? ago(d.lastSeenAt) : '—'}</td>
                    <td className="muted nowrap">{dt(d.createdAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="meta" style={{ marginTop: 8 }}>
          Баримт: <b>Ү</b> — жолоочийн үнэмлэх · <b>Г</b> — тээврийн хэрэгслийн гэрчилгээ · <b>Д</b> — даатгал · <b>З</b> — машины зураг. Ногоон нь батлагдсан, шар нь хянах, улаан нь татгалзсан, саарал нь илгээгээгүй.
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
          <div className="state" style={{ padding: 10, lineHeight: 1.5 }}>
            Нууц үг энд тавихгүй. Жолооч апп дээрээ <strong>«Бүртгүүлэх»</strong> дарж, <strong>яг энэ дугаараар</strong>
            {' '}нууц үгээ өөрөө үүсгэнэ. Тэр үед энд бүртгэсэн анкет, машин, баталгаажуулалт хэвээр үлдэнэ.
          </div>
          <label>Утас (8 орон)<input value={f.phone} onChange={(e) => set('phone', e.target.value.replace(/\D/g, '').slice(0, 8))} /></label>
          <label>Нэр<input value={f.name} onChange={(e) => set('name', e.target.value)} /></label>
          <label>Хүйс<select value={f.gender} onChange={(e) => set('gender', e.target.value)}><option value="MALE">Эрэгтэй</option><option value="FEMALE">Эмэгтэй</option></select></label>
          <label>Жолооны үнэмлэхний дугаар<input value={f.licenseNumber} onChange={(e) => set('licenseNumber', e.target.value)} /></label>
          <label>Регистрийн дугаар (заавал биш)<input value={f.registerNumber} onChange={(e) => set('registerNumber', e.target.value)} /></label>
          <div className="field-label">Машин</div>
          <div className="kv-grid">
            <label>Улсын дугаар<input value={f.plateNumber} onChange={(e) => set('plateNumber', e.target.value)} /></label>
            <label>Ангилал<select value={f.vehicleClass} onChange={(e) => set('vehicleClass', e.target.value)}>{VEHICLE_CLASSES.map((c) => <option key={c} value={c}>{vehicleClassLabel[c]}</option>)}</select></label>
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
