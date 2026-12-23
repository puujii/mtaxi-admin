import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, downloadFile } from '../api/client';
import { useAsync } from '../api/hooks';
import type { Paged, Trip, TripStatus } from '../api/types';
import { AsyncState, Badge, DateRange, Pager } from '../components/ui';
import TripDrawer from '../components/TripDrawer';
import {
  cancelledByLabel, dt, km, mnt, paymentMethodLabel, paymentStatusLabel,
  phone, tripStatusLabel, vehicleClassLabel,
} from '../components/format';

const TAKE = 25;

type SortKey = 'date' | 'passenger' | 'driver' | 'distance' | 'fare' | 'status';
type SortDir = 'asc' | 'desc';
/** Багана анх сонгоход: тоо, огноо ихээс бага руу; нэр, төлөв А-аас */
const DEFAULT_DIR: Record<SortKey, SortDir> = { date: 'desc', distance: 'desc', fare: 'desc', passenger: 'asc', driver: 'asc', status: 'asc' };
const ACTIVE_STATUSES: TripStatus[] = ['REQUESTED', 'ACCEPTED', 'ARRIVED', 'IN_PROGRESS'];

export default function TripsPage() {
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState<TripStatus | ''>((params.get('status') as TripStatus) ?? '');
  const [query, setQuery] = useState(params.get('q') ?? '');
  const [q, setQ] = useState(params.get('q')?.trim() ?? '');                     // хайлтын хойшлуулсан утга
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [cls, setCls] = useState('');
  const [pay, setPay] = useState('');
  const [sort, setSort] = useState<SortKey>((params.get('sort') as SortKey) || 'date');
  const [dir, setDir] = useState<SortDir>((params.get('dir') as SortDir) || 'desc');
  const [skip, setSkip] = useState(0);
  const [open, setOpen] = useState<string | null>(params.get('trip'));

  // Бичиж дуусахыг 350 мс хүлээгээд хайна
  useEffect(() => {
    const id = setTimeout(() => { setQ(query.trim()); setSkip(0); }, 350);
    return () => clearTimeout(id);
  }, [query]);

  // Нээлттэй аялал, төлөв, эрэмбийг URL-д хадгална — холбоос хуваалцахад яг ийм байдлаар нээгдэнэ
  useEffect(() => {
    const next = new URLSearchParams(params);
    if (open) next.set('trip', open); else next.delete('trip');
    if (status) next.set('status', status); else next.delete('status');
    if (sort !== 'date' || dir !== 'desc') { next.set('sort', sort); next.set('dir', dir); } else { next.delete('sort'); next.delete('dir'); }
    setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, status, sort, dir]);

  const trips = useAsync(
    () => api.get<Paged<Trip>>('/admin/trips', {
      status: status || undefined,
      q: q || undefined,
      from: from || undefined,
      to: to || undefined,
      vehicleClass: cls || undefined,
      paymentMethod: pay || undefined,
      sort, dir,
      take: TAKE, skip,
    }),
    [status, q, from, to, cls, pay, sort, dir, skip],
  );

  const exportCsv = () => downloadFile(
    `/admin/trips/export.csv?${new URLSearchParams({ ...(status ? { status } : {}), ...(q ? { q } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}), ...(cls ? { vehicleClass: cls } : {}), ...(pay ? { paymentMethod: pay } : {}) })}`,
    `moriflex-trips-${from || 'all'}-${to || 'all'}.csv`,
  );

  /** Баганын гарчиг дарахад: өөр багана бол анхдагч чиглэлээр, ижил бол чиглэлийг эргүүлнэ */
  const sortBy = (key: SortKey) => {
    if (key === sort) setDir(dir === 'asc' ? 'desc' : 'asc');
    else { setSort(key); setDir(DEFAULT_DIR[key]); }
    setSkip(0);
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

  const sum = trips.data?.summary;
  const count = (st: TripStatus) => sum?.byStatus[st] ?? 0;
  const pickStatus = (st: TripStatus | '') => { setStatus(st); setSkip(0); };
  // Табууд: үндсэн гурван төгсгөлийн төлөв үргэлж; явцын төлөвүүд тоо нь байвал (эсвэл сонгогдсон бол)
  const tabs: TripStatus[] = [
    'COMPLETED', 'CANCELLED', 'NO_DRIVERS',
    ...ACTIVE_STATUSES.filter((st) => count(st) > 0 || status === st),
  ];
  const filtered = !!(q || from || to || cls || pay || status);
  const clearFilters = () => { setQuery(''); setQ(''); setFrom(''); setTo(''); setCls(''); setPay(''); setStatus(''); setSkip(0); };

  return (
    <>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div>
          <h1 className="page-title">Аялал</h1>
          <p className="page-sub">Бүх аялалын бүртгэл — мөр дээр дарж дэлгэрэнгүйг, баганын гарчиг дээр дарж эрэмбэлнэ</p>
        </div>
        <div className="spacer" />
        <button className="sm" onClick={() => void exportCsv()} title="Одоогийн шүүлтүүрээр">CSV татах</button>
        <button className="sm" onClick={() => void trips.reload()}>Шинэчлэх</button>
      </div>

      {/* Төлөвийн табууд тоотойгоо (бусад шүүлтүүрт таарах аяллаас) + дууссан аяллын орлого */}
      <div className="status-tabs">
        <button className={status === '' ? 'active' : ''} onClick={() => pickStatus('')}>
          Бүгд<span className="n">{sum?.all ?? '…'}</span>
        </button>
        {tabs.map((st) => (
          <button key={st} className={`${status === st ? 'active' : ''} st-${st.toLowerCase()}`} onClick={() => pickStatus(st)}>
            <i className="st-dot" />{tripStatusLabel[st]}<span className="n">{count(st)}</span>
          </button>
        ))}
        <div className="spacer" />
        {sum && (
          <div className="status-sum">
            <span className="muted">Дууссан аяллын орлого</span>
            <strong>{mnt(sum.revenue)}</strong>
          </div>
        )}
      </div>

      <div className="toolbar">
        <input
          placeholder="Код, утас, нэр, улсын дугаар..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ minWidth: 260, flex: '1 1 260px', maxWidth: 380 }}
        />
        <select value={cls} onChange={(e) => { setCls(e.target.value); setSkip(0); }}>
          <option value="">Бүх ангилал</option>
          {Object.entries(vehicleClassLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select value={pay} onChange={(e) => { setPay(e.target.value); setSkip(0); }}>
          <option value="">Бүх төлбөр</option>
          {Object.entries(paymentMethodLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <DateRange from={from} to={to} onChange={(r) => { setFrom(r.from); setTo(r.to); setSkip(0); }} allowEmpty compact />
        {filtered && <button className="sm" onClick={clearFilters}>Шүүлтүүр арилгах</button>}
      </div>

      <AsyncState
        loading={trips.loading}
        error={trips.error}
        empty={trips.data?.items.length === 0}
        emptyText={filtered ? 'Шүүлтүүрт таарах аялал олдсонгүй' : 'Аялал олдсонгүй'}
      >
        <div className={`table-wrap ${trips.refreshing ? 'dim' : ''}`}>
          <table className="trips-table">
            <thead>
              <tr>
                {th('date', 'Код · Огноо')}
                {th('passenger', 'Зорчигч')}
                {th('driver', 'Жолооч')}
                <th>Чиглэл</th>
                <th>Ангилал</th>
                {th('distance', 'Зай', 'num')}
                {th('fare', 'Дүн', 'num')}
                <th>Төлбөр</th>
                {th('status', 'Төлөв')}
              </tr>
            </thead>
            <tbody>
              {trips.data?.items.map((t) => <TripRow key={t.id} t={t} onOpen={() => setOpen(t.id)} />)}
            </tbody>
          </table>
        </div>
        <Pager skip={skip} take={TAKE} total={trips.data?.total ?? 0} onChange={setSkip} />
      </AsyncState>

      {open && <TripDrawer tripId={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function TripRow({ t, onOpen }: { t: Trip; onOpen: () => void }) {
  const pay = t.payment;
  return (
    <tr className={`clickable st-${t.status.toLowerCase()}`} onClick={onOpen}>
      <td className="nowrap">
        <strong>{t.code}</strong>
        <div className="muted">{dt(t.requestedAt)}</div>
        {t.completedAt && <div className="meta">дууссан {dt(t.completedAt).slice(11)}</div>}
        {t.cancelledAt && <div className="meta">цуцалсан {dt(t.cancelledAt).slice(11)}</div>}
      </td>
      <td className="nowrap">
        <div>{t.passenger?.name ?? <span className="muted">Нэргүй</span>}</div>
        <div className="muted">{t.passenger ? phone(t.passenger.phone) : '-'}</div>
      </td>
      <td className="nowrap">
        {t.driver ? (
          <>
            <div>{t.driver.user.name ?? <span className="muted">Нэргүй</span>}</div>
            <div className="muted">
              {phone(t.driver.user.phone)}
              {t.vehicle && ` · ${t.vehicle.plateNumber}`}
            </div>
          </>
        ) : <span className="muted">—</span>}
      </td>
      <td style={{ minWidth: 200, maxWidth: 280 }}>
        <div className="ellipsis" title={t.pickupAddress}>{t.pickupAddress}</div>
        <div className="muted ellipsis" title={t.dropoffAddress}>→ {t.dropoffAddress}</div>
      </td>
      <td className="nowrap muted">{vehicleClassLabel[t.vehicleClass] ?? t.vehicleClass}</td>
      <td className="nowrap num muted">{km(t.actualDistanceM ?? t.estimatedDistanceM)}</td>
      <td className="nowrap num">
        {mnt(t.finalFare ?? t.estimatedFare)}
        {t.finalFare == null && <div className="muted">урьдчилсан</div>}
      </td>
      <td className="nowrap">
        <div>{paymentMethodLabel[pay?.method ?? t.paymentMethod] ?? t.paymentMethod}</div>
        {pay && (
          <div style={{ marginTop: 4 }}>
            <Badge status={pay.status} label={paymentStatusLabel[pay.status]} />
          </div>
        )}
      </td>
      <td className="nowrap">
        <Badge status={t.status} label={tripStatusLabel[t.status]} />
        {t.cancelledBy && (
          <div className="muted" style={{ marginTop: 4 }}>{cancelledByLabel[t.cancelledBy] ?? t.cancelledBy}</div>
        )}
      </td>
    </tr>
  );
}
