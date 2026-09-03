import { useEffect } from 'react';
import { api } from '../api/client';
import { useAsync } from '../api/hooks';
import type { Paged, Stats, Trip } from '../api/types';
import { AsyncState, Badge, StatCard } from '../components/ui';
import { dt, mnt, tripStatusLabel } from '../components/format';

export default function DashboardPage() {
  const stats = useAsync(() => api.get<Stats>('/admin/stats'), []);
  const active = useAsync(() => api.get<Paged<Trip>>('/admin/trips', { take: 10 }), []);

  // Хяналтын самбар 15 секунд тутам өөрөө шинэчлэгдэнэ
  useEffect(() => {
    const id = setInterval(() => {
      void stats.reload();
      void active.reload();
    }, 15000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <h1 className="page-title">Хяналтын самбар</h1>
      <p className="page-sub">15 секунд тутам автоматаар шинэчлэгдэнэ</p>

      <AsyncState loading={stats.loading} error={stats.error}>
        {stats.data && (
          <div className="cards">
            <StatCard label="Өнөөдрийн орлого" value={mnt(stats.data.todayRevenue)} />
            <StatCard label="Өнөөдрийн аялал" value={stats.data.todayTrips} />
            <StatCard label="Идэвхтэй аялал" value={stats.data.activeTrips} />
            <StatCard label="Онлайн жолооч" value={stats.data.onlineDrivers} />
            <StatCard label="Баталгаажсан жолооч" value={stats.data.drivers} />
            <StatCard label="Хүлээгдэж буй бүртгэл" value={stats.data.pendingDrivers} />
            <StatCard label="Нийт хэрэглэгч" value={stats.data.users} />
          </div>
        )}
      </AsyncState>

      <h2 className="page-title" style={{ fontSize: 18, marginTop: 32, marginBottom: 12 }}>
        Сүүлийн аялалууд
      </h2>

      <AsyncState
        loading={active.loading}
        error={active.error}
        empty={active.data?.items.length === 0}
        emptyText="Аялал бүртгэгдээгүй байна"
      >
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Код</th>
                <th>Зорчигч</th>
                <th>Жолооч</th>
                <th>Чиглэл</th>
                <th>Төлөв</th>
                <th>Дүн</th>
                <th>Огноо</th>
              </tr>
            </thead>
            <tbody>
              {active.data?.items.map((trip) => (
                <tr key={trip.id}>
                  <td className="nowrap"><strong>{trip.code}</strong></td>
                  <td>{trip.passenger?.name ?? trip.passenger?.phone ?? '-'}</td>
                  <td>{trip.driver?.user.name ?? trip.driver?.user.phone ?? <span className="muted">—</span>}</td>
                  <td>
                    <div>{trip.pickupAddress}</div>
                    <div className="muted">→ {trip.dropoffAddress}</div>
                  </td>
                  <td><Badge status={trip.status} label={tripStatusLabel[trip.status]} /></td>
                  <td className="nowrap">{mnt(trip.finalFare ?? trip.estimatedFare)}</td>
                  <td className="nowrap muted">{dt(trip.requestedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </AsyncState>
    </>
  );
}
