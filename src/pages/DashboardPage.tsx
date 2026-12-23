import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useAsync } from '../api/hooks';
import type { OnlineDriver, Paged, Stats, Trip } from '../api/types';
import { AsyncState, Badge } from '../components/ui';
import { ago, dt, mnt, phone, tripStatusLabel, vehicleClassLabel } from '../components/format';

const ACTIVE = ['REQUESTED', 'ACCEPTED', 'ARRIVED', 'IN_PROGRESS'];

/** Самбарын жижиг зураасан дүрс (emoji биш — бүх төхөөрөмжид ижил харагдана) */
const ICONS: Record<string, string> = {
  driver: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0',
  doc: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6',
  car: 'M5 16l1.5-5.5A2 2 0 0 1 8.4 9h7.2a2 2 0 0 1 1.9 1.5L19 16M4 16h16v3H4zM7.5 19v1.5M16.5 19v1.5',
  money: 'M3 7h18v10H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM6 10v4M18 10v4',
  chat: 'M4 5h16v11H9l-5 4z',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM18 14h2M14 18v2',
  web: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z',
  nodriver: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM5.6 5.6l12.8 12.8',
};
function Icon({ name, size = 20 }: { name: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={ICONS[name]} />
    </svg>
  );
}

const WEEKDAYS = ['Ня', 'Да', 'Мя', 'Лх', 'Пү', 'Ба', 'Бя'];
const pct = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 100) : 0);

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

  // Операторын хийх ажлууд — тоо нь 0 бол харуулахгүй
  const todos = s ? [
    { icon: 'driver', n: s.pendingDrivers, label: 'Жолооч хянах', hint: 'шинэ бүртгэл', to: '/drivers?status=PENDING' },
    { icon: 'doc', n: s.pendingDocuments, label: 'Баримт хянах', hint: 'үнэмлэх, гэрчилгээ, зураг', to: '/documents' },
    { icon: 'car', n: s.pendingClassVehicles ?? 0, label: 'Ангилал батлах', hint: 'жолоочийн хүссэн ангилал', to: '/vehicles' },
    { icon: 'money', n: s.pendingTariffRequests ?? 0, label: 'Тариф батлах', hint: 'өөрчлөлт шийдвэр хүлээж буй', to: '/tariffs' },
    { icon: 'money', n: s.pendingPayouts ?? 0, label: 'Орлого татах хүсэлт', hint: 'шилжүүлэг хүлээж буй', to: '/finance' },
    { icon: 'chat', n: s.openComplaints, label: 'Гомдол', hint: 'шийдээгүй', to: '/complaints' },
    { icon: 'web', n: s.newLeads + s.newBookings, label: 'Вэбсайтын хүсэлт', hint: 'шинэ', to: '/website' },
    { icon: 'qr', n: s.pendingQpay, label: 'Төлөгдөөгүй QPay', hint: 'нэхэмжлэх нээлттэй', to: '/trips' },
  ].filter((t) => t.n > 0) : [];

  const week = s?.week ?? [];
  const yesterday = week.length >= 2 ? week[week.length - 2] : null;
  const w = week.reduce((acc, d) => ({ trips: acc.trips + d.trips, completed: acc.completed + d.completed, noDrivers: acc.noDrivers + d.noDrivers, cancelled: acc.cancelled + d.cancelled, revenue: acc.revenue + d.revenue }), { trips: 0, completed: 0, noDrivers: 0, cancelled: 0, revenue: 0 });
  const maxTrips = Math.max(1, ...week.map((d) => d.trips));

  return (
    <>
      <h1 className="page-title">Хяналтын самбар</h1>
      <p className="page-sub"><span className="live-dot" />Шууд · 15 секунд тутам шинэчлэгдэнэ</p>

      <AsyncState loading={stats.loading && !s} error={stats.error}>
        {s && (
          <>
            {/* ---- 1. Анхаарал шаардах зүйлс */}
            <div className="dash-head">Анхаарал шаардах зүйлс{todos.length > 0 && <span className="count">{todos.length}</span>}</div>
            {todos.length === 0 ? (
              <div className="dash-ok"><span className="dot ok" />Хүлээгдэж буй ажил алга — бүх зүйл шийдэгдсэн</div>
            ) : (
              <div className="todo-grid">
                {todos.map((t) => (
                  <Link key={t.label} className="todo" to={t.to}>
                    <span className="todo-icon"><Icon name={t.icon} /></span>
                    <span className="todo-body">
                      <span className="todo-label">{t.label}</span>
                      <span className="todo-hint">{t.hint}</span>
                    </span>
                    <span className="todo-n">{t.n}</span>
                  </Link>
                ))}
              </div>
            )}

            {/* ---- 2. Өнөөдөр */}
            <div className="dash-head">Өнөөдөр</div>
            <div className="kpi-grid">
              <div className="kpi">
                <div className="kpi-label">Аялал</div>
                <div className="kpi-value">{s.todayTrips}</div>
                <div className="kpi-sub">
                  дууссан {s.todayCompleted} · цуцалсан {s.todayCancelled}
                  {s.todayNoDrivers > 0 && <> · <Link className="neg" to="/trips?status=NO_DRIVERS">жолооч олдоогүй {s.todayNoDrivers}</Link></>}
                </div>
                {yesterday && <div className="kpi-foot">өчигдөр {yesterday.trips}</div>}
              </div>
              <div className="kpi">
                <div className="kpi-label">Гүйцэтгэл</div>
                <div className={`kpi-value ${s.todayTrips > 0 && pct(s.todayCompleted, s.todayTrips) < 50 ? 'neg' : ''}`}>
                  {s.todayTrips > 0 ? `${pct(s.todayCompleted, s.todayTrips)}%` : '—'}
                </div>
                <div className="kpi-sub">дуудлагын хэд нь аялал болж дууссан</div>
                {yesterday && <div className="kpi-foot">өчигдөр {yesterday.trips > 0 ? `${pct(yesterday.completed, yesterday.trips)}%` : '—'}</div>}
              </div>
              <div className="kpi">
                <div className="kpi-label">Орлого</div>
                <div className="kpi-value">{mnt(s.todayRevenue)}</div>
                <div className="kpi-sub">үүнээс шимтгэл {mnt(s.todayCommission)}</div>
                {yesterday && <div className="kpi-foot">өчигдөр {mnt(yesterday.revenue)}</div>}
              </div>
              <div className="kpi">
                <div className="kpi-label">Онлайн жолооч</div>
                <div className="kpi-value">{s.onlineDrivers}<span className="kpi-of"> / {s.drivers}</span></div>
                <div className="kpi-bar"><div style={{ width: `${pct(s.onlineDrivers, s.drivers)}%` }} /></div>
                <div className="kpi-sub">баталгаажсан жолоочийн {pct(s.onlineDrivers, s.drivers)}%</div>
              </div>
              <div className="kpi">
                <div className="kpi-label">Идэвхтэй аялал</div>
                <div className="kpi-value">{s.activeTrips}</div>
                <div className="kpi-sub">яг одоо явж буй, хайж буй</div>
              </div>
              <div className="kpi">
                <div className="kpi-label">Хэрэглэгч</div>
                <div className="kpi-value">{s.users}</div>
                <div className="kpi-sub">нийт бүртгэл (зорчигч, жолооч)</div>
              </div>
            </div>

            {/* ---- 3. Сүүлийн 7 хоног + яг одоо */}
            <div className="dash-grid" style={{ marginTop: 22 }}>
              <div className="panel" style={{ marginBottom: 0 }}>
                <div className="row" style={{ alignItems: 'baseline', flexWrap: 'wrap', gap: '4px 16px' }}>
                  <strong style={{ fontSize: 15 }}>Сүүлийн 7 хоног</strong>
                  <span className="muted">
                    {w.trips} дуудлага · гүйцэтгэл {pct(w.completed, w.trips)}% · орлого {mnt(w.revenue)}
                  </span>
                </div>
                {w.trips === 0 && <div className="dash-empty">Сүүлийн 7 хоногт дуудлага бүртгэгдээгүй</div>}
                {w.trips > 0 && (
                  <>
                    <div className="week-chart">
                      {week.map((d, i) => {
                        const other = Math.max(0, d.trips - d.completed - d.cancelled - d.noDrivers);
                        const h = (n: number) => `${(n / maxTrips) * 100}%`;
                        const date = new Date(`${d.day}T00:00:00`);
                        return (
                          <div key={d.day} className={`week-col ${i === week.length - 1 ? 'today' : ''}`}
                            title={`${d.day}: ${d.trips} дуудлага — дууссан ${d.completed}, цуцалсан ${d.cancelled}, жолооч олдоогүй ${d.noDrivers} · ${mnt(d.revenue)}`}>
                            <div className="week-n">{d.trips || ''}</div>
                            <div className="week-bar">
                              <div className="seg nodriver" style={{ height: h(d.noDrivers) }} />
                              <div className="seg cancelled" style={{ height: h(d.cancelled + other) }} />
                              <div className="seg done" style={{ height: h(d.completed) }} />
                            </div>
                            <div className="week-day">{i === week.length - 1 ? 'Өнөөдөр' : WEEKDAYS[date.getDay()]}</div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="week-legend">
                      <span><i className="seg done" />Дууссан {w.completed}</span>
                      <span><i className="seg cancelled" />Цуцалсан, бусад {w.trips - w.completed - w.noDrivers}</span>
                      <span><i className="seg nodriver" />Жолооч олдоогүй {w.noDrivers}</span>
                    </div>
                    {w.trips >= 5 && pct(w.noDrivers, w.trips) >= 30 && (
                      <div className="dash-warn">
                        <Icon name="nodriver" size={16} />
                        Дуудлагын {pct(w.noDrivers, w.trips)}%-д жолооч олдоогүй байна — онлайн жолоочийн тоо хүрэлцэхгүй байж магадгүй.
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="panel" style={{ marginBottom: 0 }}>
                <div className="row" style={{ alignItems: 'baseline' }}>
                  <strong style={{ fontSize: 15 }}>Онлайн жолооч</strong>
                  <span className="muted">{online.data?.total ?? 0}</span>
                </div>
                <AsyncState loading={online.loading && !online.data} error={online.error}>
                  {online.data?.items.length === 0 ? (
                    <div className="dash-empty">Одоогоор онлайн жолооч алга</div>
                  ) : (
                    <div className="online-list">
                      {online.data?.items.map((d) => {
                        const v = d.vehicles[0];
                        const p = d.position;
                        return (
                          <div key={d.id} className="online-row">
                            <span className={`dot ${p ? (p.fresh ? 'ok' : 'amber') : 'gray'}`} title={p ? `байршил ${ago(p.updatedAt)}` : 'байршил ирээгүй'} />
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div className="ellipsis">{d.user.name ?? 'Нэргүй'} <span className="muted">{phone(d.user.phone)}</span></div>
                              <div className="meta ellipsis">
                                {v ? `${vehicleClassLabel[v.vehicleClass] ?? v.vehicleClass} · ${v.plateNumber}` : 'машингүй'}
                                {p && <> · <a className="link" target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${p.lat},${p.lng}`}>газрын зураг</a></>}
                              </div>
                            </div>
                            {d.availability === 'ON_TRIP'
                              ? <Link to={d.currentTrip ? `/trips?trip=${d.currentTrip.id}` : '/trips'}><Badge status="ON_TRIP" label="Аялалд" /></Link>
                              : <Badge status="ONLINE" label="Чөлөөтэй" />}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </AsyncState>
              </div>
            </div>
          </>
        )}
      </AsyncState>

      {/* ---- 4. Яг одоо явж буй аялал (байвал л) */}
      {activeTrips.length > 0 && (
        <>
          <div className="dash-head" style={{ marginTop: 26 }}>Идэвхтэй аялал<span className="count">{activeTrips.length}</span></div>
          <TripTable trips={activeTrips} />
        </>
      )}

      <div className="dash-head" style={{ marginTop: 26 }}>
        Сүүлийн аялалууд
        <Link to="/trips" className="link" style={{ marginLeft: 'auto', fontWeight: 500, textTransform: 'none', letterSpacing: 0 }}>Бүгдийг харах →</Link>
      </div>
      <AsyncState loading={recent.loading && !recent.data} error={recent.error} empty={finishedTrips.length === 0} emptyText="Аялал бүртгэгдээгүй байна">
        <TripTable trips={finishedTrips} />
      </AsyncState>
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
              <td style={{ maxWidth: 320 }}>
                <div className="ellipsis" title={trip.pickupAddress}>{trip.pickupAddress}</div>
                <div className="muted ellipsis" title={trip.dropoffAddress}>→ {trip.dropoffAddress}</div>
              </td>
              <td className="nowrap"><Badge status={trip.status} label={tripStatusLabel[trip.status]} /></td>
              <td className="nowrap num">{mnt(trip.finalFare ?? trip.estimatedFare)}</td>
              <td className="nowrap muted">{dt(trip.requestedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
