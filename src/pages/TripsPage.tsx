import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { useAsync } from '../api/hooks';
import type { Paged, Trip, TripStatus } from '../api/types';
import { AsyncState, Badge, Pager } from '../components/ui';
import TripDrawer from '../components/TripDrawer';
import {
  cancelledByLabel, dateInput, dt, km, mnt, paymentMethodLabel, paymentStatusLabel,
  phone, tripStatusLabel, vehicleClassLabel,
} from '../components/format';

const TAKE = 25;

const STATUSES: TripStatus[] = [
  'REQUESTED', 'ACCEPTED', 'ARRIVED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_DRIVERS',
];

type Range = '' | 'today' | 'week' | 'month';

/** Богино сонголтыг from/to огноо болгоно */
function rangeDates(r: Range): { from: string; to: string } {
  const now = new Date();
  const to = dateInput(now);
  if (r === 'today') return { from: to, to };
  const from = new Date(now);
  from.setDate(now.getDate() - (r === 'week' ? 6 : 29));
  return { from: dateInput(from), to };
}

export default function TripsPage() {
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState<TripStatus | ''>((params.get('status') as TripStatus) ?? '');
  const [query, setQuery] = useState(params.get('q') ?? '');
  const [q, setQ] = useState(params.get('q')?.trim() ?? '');                     // хайлтын хойшлуулсан утга
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [cls, setCls] = useState('');
  const [skip, setSkip] = useState(0);
  const [open, setOpen] = useState<string | null>(params.get('trip'));

  // Бичиж дуусахыг 350 мс хүлээгээд хайна
  useEffect(() => {
    const id = setTimeout(() => { setQ(query.trim()); setSkip(0); }, 350);
    return () => clearTimeout(id);
  }, [query]);

  // Нээлттэй аялалыг URL-д хадгална — холбоос хуваалцахад шууд нээгдэнэ
  useEffect(() => {
    const next = new URLSearchParams(params);
    if (open) next.set('trip', open); else next.delete('trip');
    if (status) next.set('status', status); else next.delete('status');
    setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, status]);

  const trips = useAsync(
    () => api.get<Paged<Trip>>('/admin/trips', {
      status: status || undefined,
      q: q || undefined,
      from: from || undefined,
      to: to || undefined,
      vehicleClass: cls || undefined,
      take: TAKE, skip,
    }),
    [status, q, from, to, cls, skip],
  );

  const activeRange: Range = (['today', 'week', 'month'] as Range[]).find((r) => {
    const d = rangeDates(r);
    return d.from === from && d.to === to;
  }) ?? '';

  const applyRange = (r: Range) => {
    if (!r) { setFrom(''); setTo(''); } else { const d = rangeDates(r); setFrom(d.from); setTo(d.to); }
    setSkip(0);
  };

  return (
    <>
      <h1 className="page-title">Аялал</h1>
      <p className="page-sub">
        Бүх аялалын бүртгэл — мөр дээр дарж дэлгэрэнгүйг харна
        {trips.data ? ` · нийт ${trips.data.total}` : ''}
      </p>

      <div className="toolbar">
        <input
          placeholder="Код, утас, нэр, улсын дугаар..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ minWidth: 260 }}
        />
        <select value={status} onChange={(e) => { setStatus(e.target.value as TripStatus | ''); setSkip(0); }}>
          <option value="">Бүх төлөв</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>{tripStatusLabel[s]}</option>
          ))}
        </select>
        <select value={cls} onChange={(e) => { setCls(e.target.value); setSkip(0); }}>
          <option value="">Бүх ангилал</option>
          {Object.entries(vehicleClassLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select value={activeRange} onChange={(e) => applyRange(e.target.value as Range)}>
          <option value="">Бүх хугацаа</option>
          <option value="today">Өнөөдөр</option>
          <option value="week">Сүүлийн 7 хоног</option>
          <option value="month">Сүүлийн 30 хоног</option>
        </select>
        <input type="date" value={from} max={to || undefined} onChange={(e) => { setFrom(e.target.value); setSkip(0); }} />
        <span className="muted">—</span>
        <input type="date" value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); setSkip(0); }} />
        <div className="spacer" />
        <button onClick={() => void trips.reload()}>Шинэчлэх</button>
      </div>

      <AsyncState
        loading={trips.loading}
        error={trips.error}
        empty={trips.data?.items.length === 0}
        emptyText="Аялал олдсонгүй"
      >
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Код · Огноо</th>
                <th>Зорчигч</th>
                <th>Жолооч</th>
                <th>Чиглэл</th>
                <th>Ангилал</th>
                <th>Зай</th>
                <th className="num">Дүн</th>
                <th>Төлбөр</th>
                <th>Төлөв</th>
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
    <tr className="clickable" onClick={onOpen}>
      <td className="nowrap">
        <strong>{t.code}</strong>
        <div className="muted">{dt(t.requestedAt)}</div>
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
      <td style={{ minWidth: 220, maxWidth: 340 }}>
        <div className="ellipsis" title={t.pickupAddress}>{t.pickupAddress}</div>
        <div className="muted ellipsis" title={t.dropoffAddress}>→ {t.dropoffAddress}</div>
      </td>
      <td className="nowrap muted">{vehicleClassLabel[t.vehicleClass] ?? t.vehicleClass}</td>
      <td className="nowrap muted">{km(t.actualDistanceM ?? t.estimatedDistanceM)}</td>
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
      <td>
        <Badge status={t.status} label={tripStatusLabel[t.status]} />
        {t.cancelledBy && (
          <div className="muted" style={{ marginTop: 4 }}>{cancelledByLabel[t.cancelledBy] ?? t.cancelledBy}</div>
        )}
      </td>
    </tr>
  );
}
