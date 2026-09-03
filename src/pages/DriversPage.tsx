import { useState } from 'react';
import { api } from '../api/client';
import { useAsync } from '../api/hooks';
import type { Driver, DriverStatus, Paged } from '../api/types';
import { AsyncState, Badge, Pager } from '../components/ui';
import { driverStatusLabel, dt, phone, vehicleClassLabel } from '../components/format';

const TAKE = 25;

export default function DriversPage() {
  const [status, setStatus] = useState<DriverStatus | ''>('');
  const [query, setQuery] = useState('');
  const [skip, setSkip] = useState(0);
  const [saving, setSaving] = useState<string | null>(null);

  const drivers = useAsync(
    () => api.get<Paged<Driver>>('/admin/drivers', { status: status || undefined, q: query || undefined, take: TAKE, skip }),
    [status, query, skip],
  );

  const setDriverStatus = async (id: string, next: DriverStatus) => {
    setSaving(id);
    try {
      await api.patch(`/admin/drivers/${id}/status`, { status: next });
      await drivers.reload();
    } finally {
      setSaving(null);
    }
  };

  return (
    <>
      <h1 className="page-title">Жолооч</h1>
      <p className="page-sub">Бүртгэл баталгаажуулах, түдгэлзүүлэх</p>

      <div className="toolbar">
        <select value={status} onChange={(e) => { setStatus(e.target.value as DriverStatus | ''); setSkip(0); }}>
          <option value="">Бүх төлөв</option>
          <option value="PENDING">Хянагдаж буй</option>
          <option value="APPROVED">Баталгаажсан</option>
          <option value="REJECTED">Татгалзсан</option>
          <option value="SUSPENDED">Түдгэлзүүлсэн</option>
        </select>
        <input
          placeholder="Нэр эсвэл утас..."
          value={query}
          onChange={(e) => { setQuery(e.target.value); setSkip(0); }}
        />
        <div className="spacer" />
        <button onClick={() => void drivers.reload()}>Шинэчлэх</button>
      </div>

      <AsyncState
        loading={drivers.loading}
        error={drivers.error}
        empty={drivers.data?.items.length === 0}
        emptyText="Жолооч олдсонгүй"
      >
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Жолооч</th>
                <th>Машин</th>
                <th>Үнэмлэх</th>
                <th>Аялал</th>
                <th>Төлөв</th>
                <th>Бүртгүүлсэн</th>
                <th>Үйлдэл</th>
              </tr>
            </thead>
            <tbody>
              {drivers.data?.items.map((d) => {
                const vehicle = d.vehicles[0];
                return (
                  <tr key={d.id}>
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
                    <td className="muted nowrap">{d.licenseNumber}</td>
                    <td>{d.totalTrips}</td>
                    <td>
                      <Badge status={d.status} label={driverStatusLabel[d.status]} />
                      {d.availability !== 'OFFLINE' && (
                        <div style={{ marginTop: 4 }}>
                          <Badge status={d.availability} label={d.availability === 'ON_TRIP' ? 'Аялалд' : 'Онлайн'} />
                        </div>
                      )}
                    </td>
                    <td className="muted nowrap">{dt(d.createdAt)}</td>
                    <td>
                      <div className="row">
                        {d.status !== 'APPROVED' && (
                          <button
                            className="primary sm"
                            disabled={saving === d.id}
                            onClick={() => setDriverStatus(d.id, 'APPROVED')}
                          >
                            Батлах
                          </button>
                        )}
                        {d.status === 'PENDING' && (
                          <button className="danger sm" disabled={saving === d.id} onClick={() => setDriverStatus(d.id, 'REJECTED')}>
                            Татгалзах
                          </button>
                        )}
                        {d.status === 'APPROVED' && (
                          <button className="danger sm" disabled={saving === d.id} onClick={() => setDriverStatus(d.id, 'SUSPENDED')}>
                            Түдгэлзүүлэх
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pager skip={skip} take={TAKE} total={drivers.data?.total ?? 0} onChange={setSkip} />
      </AsyncState>
    </>
  );
}
