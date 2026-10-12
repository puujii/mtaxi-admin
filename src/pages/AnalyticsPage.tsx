import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { api } from '../api/client';
import { useAsync } from '../api/hooks';
import type { Analytics } from '../api/types';
import { AsyncState, Badge, StatCard } from '../components/ui';
import { mnt, phone, tierLabel, tripStatusLabel, vehicleClassLabel } from '../components/format';

const CLASSES = ['ECONOMY', 'COMFORT', 'VAN'];
const CANCEL_BY: Record<string, string> = { PASSENGER: 'Зорчигч', DRIVER: 'Жолооч', SYSTEM: 'Систем', ADMIN: 'Оператор' };

/** Аналитик тайлан — ТЗ 2а "Тайлан" модуль */
export default function AnalyticsPage() {
  const [days, setDays] = useState(30);
  const data = useAsync(() => api.get<Analytics>('/admin/analytics', { days }), [days]);
  const a = data.data;

  return (
    <>
      <h1 className="page-title">Тайлан</h1>
      <p className="page-sub">Машин, жолооч, аялал, хэрэглэгчийн аналитик</p>

      <div className="toolbar">
        <div className="tabs">
          {[7, 30, 90].map((d) => <button key={d} className={days === d ? 'active' : ''} onClick={() => setDays(d)}>{d} хоног</button>)}
        </div>
        <div className="spacer" />
        <button onClick={() => void data.reload()}>Шинэчлэх</button>
      </div>

      <AsyncState loading={data.loading} error={data.error}>
        {a && (
          <div className={data.refreshing ? 'dim' : ''}>
            {/* Машин */}
            <div className="cards" style={{ marginBottom: 20 }}>
              {CLASSES.map((c) => {
                const total = a.vehicles.byClass.find((x) => x.vehicleClass === c)?.count ?? 0;
                const online = a.vehicles.onlineByClass.find((x) => x.vehicleClass === c)?.count ?? 0;
                const engaged = a.vehicles.engagedByClass.find((x) => x.vehicleClass === c)?.count ?? 0;
                return (
                  <div className="card" key={c}>
                    <div className="label">{vehicleClassLabel[c]} машин</div>
                    <div className="value">{total}</div>
                    <div className="meta">одоо сул {online} · аялалд {engaged}</div>
                  </div>
                );
              })}
              <StatCard label="Идэвхгүй жолооч (14 хоног)" value={a.drivers.inactive14d} />
              <StatCard label="Нээлттэй гомдол" value={<Link className="link" to="/complaints">{a.complaintsOpen}</Link>} />
              <div className="card">
                <div className="label">Хэрэглэгч ({days} хоног)</div>
                <div className="value">{a.customers.total}</div>
                <div className="meta">байнгын {a.customers.frequent} · санамсаргүй {a.customers.casual}</div>
              </div>
            </div>

            <div className="dash-grid">
              <div>
                <h2 className="page-title" style={{ fontSize: 18, marginBottom: 12 }}>Өдөр тутмын аялал ба орлого</h2>
                <BarChart
                  data={a.trips.byDay.map((d) => ({ label: d.day.slice(5), value: d.trips, sub: mnt(d.revenue) }))}
                  valueLabel="аялал"
                />

                <h2 className="page-title" style={{ fontSize: 18, marginTop: 24, marginBottom: 12 }}>Цагийн ачаалал (дуудлага, УБ цагаар)</h2>
                <BarChart data={a.trips.byHour.map((h) => ({ label: `${h.hour}`, value: h.trips }))} valueLabel="дуудлага" />

                <h2 className="page-title" style={{ fontSize: 18, marginTop: 24, marginBottom: 12 }}>Ангилал, төлвөөр</h2>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Ангилал</th>{['COMPLETED', 'CANCELLED', 'NO_DRIVERS'].map((s) => <th key={s} className="num">{tripStatusLabel[s]}</th>)}<th className="num">Нийт</th></tr></thead>
                    <tbody>
                      {CLASSES.map((c) => {
                        const rows = a.trips.byClass.filter((r) => r.vehicleClass === c);
                        const n = (s: string) => rows.filter((r) => r.status === s).reduce((x, r) => x + r.count, 0);
                        const total = rows.reduce((x, r) => x + r.count, 0);
                        return (
                          <tr key={c}><td>{vehicleClassLabel[c]}</td><td className="num">{n('COMPLETED')}</td><td className="num">{n('CANCELLED')}</td><td className="num">{n('NO_DRIVERS')}</td><td className="num"><strong>{total}</strong></td></tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <h2 className="page-title" style={{ fontSize: 18, marginTop: 24, marginBottom: 12 }}>Цуцлалт хэнээс</h2>
                <div className="table-wrap">
                  <table>
                    <tbody>
                      {a.trips.cancellations.map((c) => (
                        <tr key={c.by ?? 'x'}><td>{CANCEL_BY[c.by ?? ''] ?? c.by ?? '—'}</td><td className="num"><strong>{c.count}</strong></td></tr>
                      ))}
                      {a.trips.cancellations.length === 0 && <tr><td className="muted">Цуцлалт байхгүй</td></tr>}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h2 className="page-title" style={{ fontSize: 18, marginBottom: 12 }}>Дуудлага ихтэй газрууд</h2>
                <HotMap areas={a.hotAreas} zones={a.hotZonesNow} />
                <div className="table-wrap" style={{ marginTop: 12 }}>
                  <table>
                    <thead><tr><th>#</th><th>Байршил</th><th className="num">Дуудлага</th></tr></thead>
                    <tbody>
                      {a.hotAreas.slice(0, 8).map((h, i) => (
                        <tr key={i}>
                          <td>{i + 1}</td>
                          <td><a className="link" target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${h.lat},${h.lng}`}>{h.lat.toFixed(4)}, {h.lng.toFixed(4)} ↗</a></td>
                          <td className="num">{h.requests}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <h2 className="page-title" style={{ fontSize: 18, marginTop: 24, marginBottom: 12 }}>Жолоочийн саналын хариу</h2>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Жолооч</th><th className="num">Зөвшөөрсөн</th><th className="num">Татгалзсан</th><th className="num">Хариугүй</th><th className="num">%</th></tr></thead>
                    <tbody>
                      {a.drivers.acceptance.map((d) => {
                        const total = d.accepted + d.rejected + d.ignored;
                        const pct = total ? Math.round((d.accepted / total) * 100) : 0;
                        return (
                          <tr key={d.driverId}>
                            <td>
                              <Link className="link" to={`/drivers?driver=${d.driverId}`}>{d.name ?? 'Нэргүй'}</Link>
                              <div className="muted">{phone(d.phone)} · <Badge status={d.tier === 'DIAMOND' ? 'APPROVED' : d.tier === 'PLATINUM' ? 'PENDING' : 'NONE'} label={tierLabel[d.tier]} /></div>
                            </td>
                            <td className="num">{d.accepted}</td>
                            <td className="num">{d.rejected}</td>
                            <td className="num">{d.ignored}</td>
                            <td className={`num ${pct < 50 ? 'neg' : pct >= 80 ? 'pos' : ''}`}>{pct}%</td>
                          </tr>
                        );
                      })}
                      {a.drivers.acceptance.length === 0 && <tr><td className="muted">Санал илгээгдээгүй</td></tr>}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}
      </AsyncState>
    </>
  );
}

/** Нэг цуврал баганан диаграм — hover дээр утга харуулна */
function BarChart({ data, valueLabel }: { data: { label: string; value: number; sub?: string }[]; valueLabel: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const [hover, setHover] = useState<number | null>(null);
  if (data.length === 0) return <div className="state">Өгөгдөл байхгүй</div>;
  return (
    <div className="chart">
      <div className="chart-bars" onMouseLeave={() => setHover(null)}>
        {data.map((d, i) => (
          <div key={i} className="chart-col" onMouseEnter={() => setHover(i)}>
            <div className="chart-bar" style={{ height: `${Math.max(2, (d.value / max) * 100)}%`, opacity: hover === null || hover === i ? 1 : 0.55 }} />
            {hover === i && (
              <div className="chart-tip">
                <strong>{d.value}</strong> {valueLabel}{d.sub ? ` · ${d.sub}` : ''}<div className="meta">{d.label}</div>
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="chart-axis">
        {data.map((d, i) => (
          <span key={i} style={{ visibility: data.length > 12 && i % Math.ceil(data.length / 12) !== 0 ? 'hidden' : 'visible' }}>{d.label}</span>
        ))}
      </div>
    </div>
  );
}

/** Халуун газрууд — Leaflet/OpenStreetMap (түлхүүр шаардахгүй) */
function HotMap({ areas, zones }: { areas: Analytics['hotAreas']; zones: Analytics['hotZonesNow'] }) {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    if (!mapRef.current) {
      mapRef.current = L.map(ref.current, { zoomControl: false, attributionControl: false }).setView([47.9184, 106.9177], 12);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18 }).addTo(mapRef.current);
    }
    const map = mapRef.current;
    const layer = L.layerGroup().addTo(map);
    const max = Math.max(1, ...areas.map((a) => a.requests));
    for (const a of areas) {
      L.circleMarker([a.lat, a.lng], { radius: 8 + (a.requests / max) * 22, color: '#e0453a', weight: 1, fillColor: '#e0453a', fillOpacity: 0.35 })
        .bindTooltip(`${a.requests} дуудлага`).addTo(layer);
    }
    for (const z of zones) {
      L.circle([z.lat, z.lng], { radius: z.radiusM, color: z.source === 'manual' ? '#00a86b' : '#f5a524', weight: 2, fillOpacity: 0.08, dashArray: z.source === 'auto' ? '6 6' : undefined })
        .bindTooltip(z.source === 'manual' ? `${z.name ?? 'Эрэлтийн бүс'} ×${z.multiplier}` : `Халуун бүс (одоо): ${z.count} дуудлага`).addTo(layer);
    }
    if (areas.length) map.fitBounds(areas.map((a) => [a.lat, a.lng] as [number, number]), { padding: [30, 30], maxZoom: 14 });
    return () => { layer.remove(); };
  }, [areas, zones]);

  return <div ref={ref} style={{ height: 320, borderRadius: 12, border: '1px solid var(--line)', overflow: 'hidden' }} />;
}
