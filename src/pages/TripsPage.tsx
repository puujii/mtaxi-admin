import { useState } from 'react';
import { api } from '../api/client';
import { useAsync } from '../api/hooks';
import type { Paged, Trip, TripStatus } from '../api/types';
import { AsyncState, Badge, Pager } from '../components/ui';
import { dt, km, mnt, tripStatusLabel, vehicleClassLabel } from '../components/format';

const TAKE = 25;

const STATUSES: TripStatus[] = [
  'REQUESTED', 'ACCEPTED', 'ARRIVED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_DRIVERS',
];

export default function TripsPage() {
  const [status, setStatus] = useState<TripStatus | ''>('');
  const [skip, setSkip] = useState(0);

  const trips = useAsync(
    () => api.get<Paged<Trip>>('/admin/trips', { status: status || undefined, take: TAKE, skip }),
    [status, skip],
  );

  return (
    <>
      <h1 className="page-title">Аялал</h1>
      <p className="page-sub">Бүх аялалын бүртгэл</p>

      <div className="toolbar">
        <select value={status} onChange={(e) => { setStatus(e.target.value as TripStatus | ''); setSkip(0); }}>
          <option value="">Бүх төлөв</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>{tripStatusLabel[s]}</option>
          ))}
        </select>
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
                <th>Код</th>
                <th>Чиглэл</th>
                <th>Зорчигч</th>
                <th>Жолооч</th>
                <th>Ангилал</th>
                <th>Зай</th>
                <th>Дүн</th>
                <th>Төлөв</th>
                <th>Огноо</th>
              </tr>
            </thead>
            <tbody>
              {trips.data?.items.map((t) => (
                <tr key={t.id}>
                  <td className="nowrap"><strong>{t.code}</strong></td>
                  <td style={{ minWidth: 240 }}>
                    <div>{t.pickupAddress}</div>
                    <div className="muted">→ {t.dropoffAddress}</div>
                  </td>
                  <td className="nowrap">{t.passenger?.name ?? t.passenger?.phone ?? '-'}</td>
                  <td className="nowrap">
                    {t.driver ? (t.driver.user.name ?? t.driver.user.phone) : <span className="muted">—</span>}
                    {t.vehicle && <div className="muted">{t.vehicle.plateNumber}</div>}
                  </td>
                  <td className="nowrap muted">{vehicleClassLabel[t.vehicleClass] ?? t.vehicleClass}</td>
                  <td className="nowrap muted">{km(t.actualDistanceM)}</td>
                  <td className="nowrap">
                    {mnt(t.finalFare ?? t.estimatedFare)}
                    {t.finalFare == null && <div className="muted">урьдчилсан</div>}
                  </td>
                  <td>
                    <Badge status={t.status} label={tripStatusLabel[t.status]} />
                    {t.cancelledBy && <div className="muted" style={{ marginTop: 4 }}>{t.cancelledBy}</div>}
                  </td>
                  <td className="nowrap muted">{dt(t.requestedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager skip={skip} take={TAKE} total={trips.data?.total ?? 0} onChange={setSkip} />
      </AsyncState>
    </>
  );
}
