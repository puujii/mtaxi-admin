import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useAsync } from '../api/hooks';
import type { OnlineDriver, Paged, Stats, Trip } from '../api/types';
import { AsyncState, Badge, StatCard } from '../components/ui';
import { ago, dt, mnt, phone, tripStatusLabel, vehicleClassLabel } from '../components/format';

const ACTIVE = ['REQUESTED', 'ACCEPTED', 'ARRIVED', 'IN_PROGRESS'];

export default function DashboardPage() {
  const stats = useAsync(() => api.get<Stats>('/admin/stats'), []);
  const recent = useAsync(() => api.get<Paged<Trip>>('/admin/trips', { take: 12 }), []);
  const online = useAsync(() => api.get<Paged<OnlineDriver>>('/admin/drivers/online'), []);

  // Хяналтын самбар 15 секунд тутам өөрөө шинэчлэгдэнэ
  useEffect(() => {
    const id = setInterval(() => {
      void stats.reload();
      void recent.reload();
      void online.reload();
    }, 15000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const s = stats.data;
  const activeTrips = recent.data?.items.filter((t) => ACTIVE.includes(t.status)) ?? [];
  const finishedTrips = recent.data?.items.filter((t) => !ACTIVE.includes(t.status)) ?? [];

  return (
    <>
      <h1 className="page-title">Хяналтын самбар</h1>
      <p className="page-sub">15 секунд тутам автоматаар шинэчлэгдэнэ</p>

      {/* Анхаарал шаардах зүйлс */}
      {s && (s.pendingDrivers > 0 || s.pendingDocuments > 0 || s.pendingQpay > 0 || s.todayNoDrivers > 0) && (
        <div className="alert-row">
          {s.pendingDrivers > 0 && (
            <Link className="alert" to="/drivers?status=PENDING">👤 Хянагдаж буй жолооч: {s.pendingDrivers}</Link>
          )}
          {s.pendingDocuments > 0 && (
            <Link className="alert" to="/documents">📄 Хянах баримт: {s.pendingDocuments}</Link>
          )}
          {s.pendingQpay > 0 && (
            <span className="alert">💳 Төлөгдөөгүй QPay: {s.pendingQpay}</span>
          )}
          {s.todayNoDrivers > 0 && (
            <Link className="alert" to="/trips?status=NO_DRIVERS">🚫 Өнөөдөр жолооч олдоогүй: {s.todayNoDrivers}</Link>
          )}
        </div>
      )}

      <AsyncState loading={stats.loading && !s} error={stats.error}>
        {s && (
          <>
            <div className="cards">
              <StatCard label="Өнөөдрийн орлого" value={mnt(s.todayRevenue)} />
              <StatCard label="Өнөөдрийн шимтгэл" value={mnt(s.todayCommission)} />
              <StatCard
                label="Өнөөдрийн аялал"
                value={<>
                  {s.todayTrips}
                  <span className="muted" style={{ fontSize: 13, fontWeight: 500, marginLeft: 8 }}>
                    дууссан {s.todayCompleted} · цуцалсан {s.todayCancelled}
                  </span>
                </>}
              />
              <StatCard label="Идэвхтэй аялал" value={s.activeTrips} />
              <StatCard label="Онлайн жолооч" value={`${s.onlineDrivers} / ${s.drivers}`} />
              <StatCard label="Нийт хэрэглэгч" value={s.users} />
            </div>
          </>
        )}
      </AsyncState>

      <div className="dash-grid" style={{ marginTop: 28 }}>
        <div>
          <h2 className="page-title" style={{ fontSize: 18, marginBottom: 12 }}>
            Идэвхтэй аялал
            <span className="muted" style={{ fontWeight: 500, marginLeft: 8 }}>{activeTrips.length}</span>
          </h2>
          <AsyncState loading={recent.loading && !recent.data} error={recent.error} empty={activeTrips.length === 0} emptyText="Одоогоор идэвхтэй аялал байхгүй">
            <TripTable trips={activeTrips} />
          </AsyncState>

          <h2 className="page-title" style={{ fontSize: 18, marginTop: 28, marginBottom: 12 }}>
            Сүүлийн аялалууд
            <Link to="/trips" className="link" style={{ marginLeft: 10 }}>Бүгдийг харах →</Link>
          </h2>
          <AsyncState loading={recent.loading && !recent.data} error={recent.error} empty={finishedTrips.length === 0} emptyText="Аялал бүртгэгдээгүй байна">
            <TripTable trips={finishedTrips} />
          </AsyncState>
        </div>

        <div>
          <h2 className="page-title" style={{ fontSize: 18, marginBottom: 12 }}>
            Онлайн жолооч
            <span className="muted" style={{ fontWeight: 500, marginLeft: 8 }}>{online.data?.total ?? ''}</span>
          </h2>
          <AsyncState loading={online.loading && !online.data} error={online.error} empty={online.data?.items.length === 0} emptyText="Онлайн жолооч байхгүй">
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Жолооч</th>
                    <th>Машин</th>
                    <th>Байршил</th>
                    <th>Төлөв</th>
                  </tr>
                </thead>
                <tbody>
                  {online.data?.items.map((d) => {
                    const v = d.vehicles[0];
                    const p = d.position;
                    return (
                      <tr key={d.id}>
                        <td>
                          <div>{d.user.name ?? <span className="muted">Нэргүй</span>}</div>
                          <div className="muted">{phone(d.user.phone)}</div>
                        </td>
                        <td>
                          {v ? (
                            <>
                              <div>{vehicleClassLabel[v.vehicleClass] ?? v.vehicleClass}</div>
                              <div className="muted">{v.plateNumber}</div>
                            </>
                          ) : <span className="muted">—</span>}
                        </td>
                        <td className="nowrap">
                          {p ? (
                            <a
                              className="link"
                              target="_blank"
                              rel="noreferrer"
                              href={`https://www.google.com/maps?q=${p.lat},${p.lng}`}
                              title={`${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`}
                            >
                              <span className={`dot ${p.fresh ? 'green' : 'amber'}`} />
                              {ago(p.updatedAt)}
                            </a>
                          ) : (
                            <span className="muted"><span className="dot gray" />байршил ирээгүй</span>
                          )}
                        </td>
                        <td>
                          <Badge status={d.availability} label={d.availability === 'ON_TRIP' ? 'Аялалд' : 'Онлайн'} />
                          {d.currentTrip && (
                            <div className="muted" style={{ marginTop: 4 }}>
                              <Link className="link" to={`/trips?trip=${d.currentTrip.id}`}>{d.currentTrip.code}</Link>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </AsyncState>
        </div>
      </div>
    </>
  );
}

function TripTable({ trips }: { trips: Trip[] }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Код</th>
            <th>Зорчигч</th>
            <th>Жолооч</th>
            <th>Чиглэл</th>
            <th>Төлөв</th>
            <th className="num">Дүн</th>
            <th>Огноо</th>
          </tr>
        </thead>
        <tbody>
          {trips.map((trip) => (
            <tr key={trip.id}>
              <td className="nowrap"><Link className="link" to={`/trips?trip=${trip.id}`}>{trip.code}</Link></td>
              <td className="nowrap">
                {trip.passenger?.name ?? <span className="muted">Нэргүй</span>}
                <div className="muted">{trip.passenger ? phone(trip.passenger.phone) : '-'}</div>
              </td>
              <td className="nowrap">
                {trip.driver ? (
                  <>
                    {trip.driver.user.name ?? <span className="muted">Нэргүй</span>}
                    <div className="muted">{phone(trip.driver.user.phone)}</div>
                  </>
                ) : <span className="muted">—</span>}
              </td>
              <td style={{ maxWidth: 260 }}>
                <div className="ellipsis" title={trip.pickupAddress}>{trip.pickupAddress}</div>
                <div className="muted ellipsis" title={trip.dropoffAddress}>→ {trip.dropoffAddress}</div>
              </td>
              <td><Badge status={trip.status} label={tripStatusLabel[trip.status]} /></td>
              <td className="nowrap num">{mnt(trip.finalFare ?? trip.estimatedFare)}</td>
              <td className="nowrap muted">{dt(trip.requestedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
