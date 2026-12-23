import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { api } from '../api/client';
import { useAsync } from '../api/hooks';
import type { Analytics } from '../api/types';
import { AsyncState, Badge } from '../components/ui';
import { ClassName } from '../components/ClassCar';
import { mnt, phone, tierLabel, VEHICLE_CLASSES } from '../components/format';

const CLASSES = VEHICLE_CLASSES;
const CANCEL_BY: Record<string, string> = { PASSENGER: 'Зорчигч', DRIVER: 'Жолооч', SYSTEM: 'Систем', ADMIN: 'Оператор' };
const WEEKDAYS = ['Ня', 'Да', 'Мя', 'Лх', 'Пү', 'Ба', 'Бя'];
const UB = { lat: 47.9184, lng: 106.9177 };

/**
 * Дуудлагын төлвийн өнгө — графикт. Аяллын жагсаалтын төлвийн цэгтэй ижил утгатай (ногоон = биелсэн, саарал = цуцлагдсан,
 * улаан = жолооч олдоогүй). Давхарлах дараалал нь ногоон → саарал → улаан: ногоон, улаан хоёрыг зэрэгцүүлэхгүй (өнгө ялгах
 * чадвар сул хүнд холилддог). Гурвыг цайвар/бараан дэвсгэр дээр шалгасан — өнгө солихдоо дахин шалга.
 */
const SERIES = [
  { key: 'completed', label: 'Биелсэн', color: '#0a9a61' },
  { key: 'cancelled', label: 'Цуцлагдсан', color: '#8b95a1' },
  { key: 'noDrivers', label: 'Жолооч олдоогүй', color: '#e0453a' },
  { key: 'active', label: 'Явагдаж буй', color: 'var(--line)' },
] as const;
type SeriesKey = (typeof SERIES)[number]['key'];

const pctOf = (n: number, total: number) => (total > 0 ? Math.round((n / total) * 100) : null);
const dayLabel = (iso: string) => `${iso.slice(5).replace('-', '.')} ${WEEKDAYS[new Date(`${iso}T00:00:00Z`).getUTCDay()]}`;
/** Тэнхлэгийн товч мөнгөн дүн: 950 → 950₮, 45,000 → 45к, 1,250,000 → 1.3 сая */
const compactMnt = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1).replace(/\.0$/, '')} сая` : n >= 1000 ? `${Math.round(n / 1000)}к` : `${n}₮`);
/** Тэнхлэгийн дээд утга: 1/2/4/5/10 × 10^k-ийн хамгийн ойрын дээд тал (хоёр хуваахад бүхэл гарна) */
const niceMax = (v: number) => {
  if (v <= 2) return 2;
  const p = 10 ** Math.floor(Math.log10(v));
  return ([1, 2, 4, 5, 10].find((m) => m * p >= v) ?? 10) * p;
};

/** Аналитик тойм — ТЗ 2а "Тайлан" модуль; ReportsPage-ийн "Тойм" таб дотор харагдана */
export default function AnalyticsPage({ embedded = false }: { embedded?: boolean }) {
  const [days, setDays] = useState(30);
  const data = useAsync(() => api.get<Analytics>('/admin/analytics', { days }), [days]);
  const a = data.data;
  const t = a?.trips.totals;

  return (
    <>
      {!embedded && (
        <>
          <h1 className="page-title">Тайлан</h1>
          <p className="page-sub">Машин, жолооч, аялал, хэрэглэгчийн аналитик</p>
        </>
      )}

      <div className="toolbar">
        <div className="tabs">
          {[7, 30, 90].map((d) => <button key={d} className={days === d ? 'active' : ''} onClick={() => setDays(d)}>Сүүлийн {d} хоног</button>)}
        </div>
        {a && <span className="meta">{dayLabel(a.trips.byDay[0].day)} – {dayLabel(a.trips.byDay[a.trips.byDay.length - 1].day)} (өнөөдөр), УБ цагаар</span>}
        <div className="spacer" />
        <button className="sm" onClick={() => void data.reload()}>Шинэчлэх</button>
      </div>

      <AsyncState loading={data.loading} error={data.error}>
        {a && t && (
          <div className={data.refreshing ? 'dim' : ''}>
            {/* Хугацааны гол тоонууд — эхлээд "хэр их дуудлага ирж, хэд нь биелсэн бэ" */}
            <div className="cards" style={{ marginBottom: 20 }}>
              <Kpi label="Дуудлага" value={t.requests.toLocaleString('en-US')} meta={<Delta now={t.requests} prev={t.prev.requests} days={days} />} />
              <Kpi
                label="Биелсэн аялал"
                value={t.completed.toLocaleString('en-US')}
                meta={t.requests ? <><strong>{pctOf(t.completed, t.requests)}%</strong> нь биелсэн · <Delta now={t.completed} prev={t.prev.completed} days={days} short /></> : 'дуудлага ирээгүй'}
              />
              <Kpi
                label="Аяллын орлого"
                value={mnt(t.revenue)}
                meta={<>{t.completed ? `дундаж ${mnt(Math.round(t.revenue / t.completed))} · ` : ''}<Delta now={t.revenue} prev={t.prev.revenue} days={days} short /></>}
              />
              <Kpi
                label="Жолооч олдоогүй"
                value={t.noDrivers.toLocaleString('en-US')}
                tone={(pctOf(t.noDrivers, t.requests) ?? 0) >= 20 ? 'bad' : undefined}
                meta={t.requests ? <>дуудлагын <strong>{pctOf(t.noDrivers, t.requests)}%</strong> — алдсан эрэлт</> : '—'}
              />
              <Kpi
                label="Цуцлагдсан"
                value={t.cancelled.toLocaleString('en-US')}
                meta={t.requests ? <>дуудлагын <strong>{pctOf(t.cancelled, t.requests)}%</strong></> : '—'}
              />
              <Kpi
                label="Зорчигч"
                value={a.customers.total.toLocaleString('en-US')}
                meta={<>байнгын (4+ аялал) <strong>{a.customers.frequent}</strong> · цөөн <strong>{a.customers.casual}</strong></>}
              />
            </div>

            <div className="dash-grid">
              <div>
                <Section title="Өдөр тутмын дуудлага" note="Баганын өндөр = тухайн өдөр ирсэн дуудлага; өнгө нь юу болсныг заана">
                  <Bars
                    series={SERIES.filter((s) => s.key !== 'active' || a.trips.byDay.some((d) => d.trips - d.completed - d.cancelled - d.noDrivers > 0))}
                    data={a.trips.byDay.map((d) => ({
                      label: d.day.slice(5).replace('-', '.'),
                      title: dayLabel(d.day),
                      values: { completed: d.completed, cancelled: d.cancelled, noDrivers: d.noDrivers, active: Math.max(0, d.trips - d.completed - d.cancelled - d.noDrivers) },
                      foot: d.trips ? `Нийт ${d.trips} дуудлага` : 'Дуудлага ирээгүй',
                    }))}
                    height={180}
                  />
                </Section>

                <Section title="Өдөр тутмын орлого" note="Биелсэн аяллын төлбөр (дуудлага ирсэн өдрөөр)">
                  <Bars
                    series={[{ key: 'value', label: 'Орлого', color: 'var(--brand)' }]}
                    data={a.trips.byDay.map((d) => ({
                      label: d.day.slice(5).replace('-', '.'),
                      title: dayLabel(d.day),
                      values: { value: d.revenue },
                      foot: d.completed ? `${d.completed} аялал` : 'Биелсэн аялалгүй',
                    }))}
                    height={120}
                    format={mnt}
                    axisFormat={compactMnt}
                  />
                </Section>

                <Section title="Цагийн ачаалал" note={peakNote(a.trips.byHour)}>
                  <Bars
                    series={[{ key: 'value', label: 'Дуудлага', color: 'var(--brand)' }]}
                    data={a.trips.byHour.map((h) => ({
                      label: String(h.hour).padStart(2, '0'),
                      title: `${String(h.hour).padStart(2, '0')}:00–${String((h.hour + 1) % 24).padStart(2, '0')}:00`,
                      values: { value: h.trips },
                    }))}
                    height={120}
                    labelEvery={2}
                  />
                </Section>

                <Section title="Ангиллаар" note="Аль ангилалд эрэлт байгаа, хэд нь биелж байгаа">
                  <ClassTable a={a} />
                </Section>
              </div>

              <div>
                <Section title="Дуудлага ихтэй газрууд" note="Суух цэгээр, ойролцоогоор 1 км-ийн нүдээр бүлэглэсэн">
                  <HotMap areas={a.hotAreas} zones={a.hotZonesNow} />
                  <HotList areas={a.hotAreas} />
                </Section>

                <Section title="Цуцлалт хэнээс" note={`Сүүлийн ${days} хоногт цуцлагдсан аялал`}>
                  <CancelList rows={a.trips.cancellations} />
                </Section>

                <Section title="Машины парк — одоо" note="Хугацаанаас үл хамаарна: яг одоогийн байдал">
                  <FleetTable a={a} />
                </Section>

                <Section title="Жолоочийн саналын хариу" note="Илгээсэн дуудлагын саналд хэрхэн хариулсан — хамгийн олон санал авсан нь эхэнд">
                  <AcceptanceTable rows={a.drivers.acceptance} />
                </Section>
              </div>
            </div>
          </div>
        )}
      </AsyncState>
    </>
  );
}

/* ---------------- Жижиг хэсгүүд ---------------- */

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="an-section">
      <h2>{title}</h2>
      {note && <p className="meta">{note}</p>}
      {children}
    </section>
  );
}

function Kpi({ label, value, meta, tone }: { label: string; value: ReactNode; meta?: ReactNode; tone?: 'bad' }) {
  return (
    <div className={`card ${tone === 'bad' ? 'an-kpi-bad' : ''}`}>
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      {meta && <div className="meta">{meta}</div>}
    </div>
  );
}

/** Өмнөх ижил урттай үетэй харьцуулсан өөрчлөлт — сум + хувь (өнгөөр дангаар нь биш) */
function Delta({ now, prev, days, short = false }: { now: number; prev: number; days: number; short?: boolean }) {
  if (!prev) return <span>{short ? 'өмнөх үед 0' : `өмнөх ${days} хоногт өгөгдөлгүй`}</span>;
  const p = Math.round(((now - prev) / prev) * 100);
  return (
    <span title={`Өмнөх ${days} хоногт: ${prev.toLocaleString('en-US')}`}>
      <span className={p > 0 ? 'pos' : p < 0 ? 'neg' : ''}>{p > 0 ? '▲' : p < 0 ? '▼' : '='} {Math.abs(p)}%</span>
      {short ? '' : ` өмнөх ${days} хоногоос`}
    </span>
  );
}

const peakNote = (byHour: Analytics['trips']['byHour']) => {
  const max = Math.max(0, ...byHour.map((h) => h.trips));
  if (max === 0) return 'Дуудлага ирсэн цагаар (УБ)';
  const top = [...byHour].sort((x, y) => y.trips - x.trips).slice(0, 2).filter((h) => h.trips > 0).sort((x, y) => x.hour - y.hour);
  return `Дуудлага ирсэн цагаар (УБ) · оргил: ${top.map((h) => `${String(h.hour).padStart(2, '0')}:00`).join(', ')}`;
};

/* ---------------- Баганан график ---------------- */

interface BarDatum { label: string; title: string; values: Record<string, number>; foot?: string }

/**
 * Баганан график — нэг эсвэл давхарласан хэд хэдэн цуврал. Нэг босоо тэнхлэг (хоёр хэмжигдэхүүнийг хоёр графикт зурна),
 * сүлжээний шугам бүдэг, давхар хэсгүүдийн хооронд 2px зай, дээр очиход задаргаатай tooltip.
 */
function Bars({ series, data, height, format = (n) => n.toLocaleString('en-US'), axisFormat, labelEvery }: {
  series: readonly { key: string; label: string; color: string }[];
  data: BarDatum[];
  height: number;
  format?: (n: number) => string;
  axisFormat?: (n: number) => string;
  labelEvery?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const totalOf = (d: BarDatum) => series.reduce((s, x) => s + (d.values[x.key] ?? 0), 0);
  const peak = Math.max(0, ...data.map(totalOf));
  const top = niceMax(peak);
  const axis = axisFormat ?? format;
  const every = labelEvery ?? Math.max(1, Math.ceil(data.length / 10));
  const stacked = series.length > 1;

  return (
    <div className="an-chart">
      {stacked && (
        <div className="an-legend">
          {series.map((s) => <span key={s.key}><i style={{ background: s.color }} />{s.label}</span>)}
        </div>
      )}
      {peak === 0 ? <div className="an-empty" style={{ height }}>Энэ хугацаанд өгөгдөл алга</div> : (
        <div className="an-plot-row">
          <div className="an-yaxis" style={{ height }}>
            <span>{axis(top)}</span><span>{axis(top / 2)}</span><span>0</span>
          </div>
          <div className="an-plot-wrap">
            <div className="an-plot" style={{ height }} onMouseLeave={() => setHover(null)}>
              <i className="an-grid" style={{ top: 0 }} /><i className="an-grid" style={{ top: '50%' }} /><i className="an-grid base" style={{ bottom: 0 }} />
              {data.map((d, i) => {
                const total = totalOf(d);
                const segs = series.filter((s) => (d.values[s.key] ?? 0) > 0);
                return (
                  <div key={i} className={`an-col ${hover === i ? 'hover' : ''}`} onMouseEnter={() => setHover(i)}>
                    <div className="an-stack" style={{ height: `${(total / top) * 100}%` }}>
                      {/* Доороос дээш: эхний цуврал суурь дээр */}
                      {[...segs].reverse().map((s) => (
                        <div key={s.key} className="an-seg" style={{ flex: d.values[s.key], background: s.color }} />
                      ))}
                    </div>
                    {hover === i && (
                      <div className={`an-tip ${i > data.length * 0.66 ? 'right' : i < data.length * 0.33 ? 'left' : ''}`}>
                        <div className="an-tip-title">{d.title}</div>
                        {stacked ? series.filter((s) => (d.values[s.key] ?? 0) > 0).map((s) => (
                          <div key={s.key} className="an-tip-row"><i style={{ background: s.color }} />{s.label}<strong>{format(d.values[s.key])}</strong></div>
                        )) : <div className="an-tip-row">{series[0].label}<strong>{format(total)}</strong></div>}
                        {d.foot && <div className="an-tip-foot">{d.foot}</div>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="an-xaxis">
              {data.map((d, i) => <span key={i}>{i % every === 0 ? d.label : ''}</span>)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------- Хүснэгтүүд ---------------- */

/** Хэвтээ харьцааны зураас — нэг мөрийн биелсэн / цуцлагдсан / олдоогүй хувь */
function ShareBar({ parts }: { parts: { key: SeriesKey; value: number }[] }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  if (total === 0) return null;
  return (
    <div className="an-share">
      {parts.filter((p) => p.value > 0).map((p) => (
        <i key={p.key} style={{ flex: p.value, background: SERIES.find((s) => s.key === p.key)!.color }} title={`${SERIES.find((s) => s.key === p.key)!.label}: ${p.value}`} />
      ))}
    </div>
  );
}

function ClassTable({ a }: { a: Analytics }) {
  const rows = CLASSES.map((c) => {
    const r = a.trips.byClass.filter((x) => x.vehicleClass === c);
    const n = (s: string) => r.filter((x) => x.status === s).reduce((x, y) => x + y.count, 0);
    return { c, total: r.reduce((x, y) => x + y.count, 0), completed: n('COMPLETED'), cancelled: n('CANCELLED'), noDrivers: n('NO_DRIVERS') };
  });
  const sum = (k: 'total' | 'completed' | 'cancelled' | 'noDrivers') => rows.reduce((s, r) => s + r[k], 0);
  return (
    <div className="table-wrap">
      <table className="an-table">
        <thead>
          <tr><th>Ангилал</th><th className="num">Дуудлага</th><th className="num">Биелсэн</th><th className="num">Цуцлагдсан</th><th className="num">Жолооч олдоогүй</th><th style={{ width: '26%' }}>Биелэлт</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.c} className={r.total === 0 ? 'an-zero' : ''}>
              <td><ClassName code={r.c} /></td>
              <td className="num"><strong>{r.total}</strong></td>
              <td className="num">{r.completed}</td>
              <td className="num">{r.cancelled}</td>
              <td className="num">{r.noDrivers}</td>
              <td>
                {r.total === 0 ? <span className="muted">дуудлага ирээгүй</span> : (
                  <div className="an-share-row">
                    <ShareBar parts={[{ key: 'completed', value: r.completed }, { key: 'cancelled', value: r.cancelled }, { key: 'noDrivers', value: r.noDrivers }]} />
                    <span className="nowrap">{pctOf(r.completed, r.total)}%</span>
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>Нийт</td><td className="num">{sum('total')}</td><td className="num">{sum('completed')}</td><td className="num">{sum('cancelled')}</td><td className="num">{sum('noDrivers')}</td>
            <td>{sum('total') ? `${pctOf(sum('completed'), sum('total'))}%` : '—'}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function CancelList({ rows }: { rows: Analytics['trips']['cancellations'] }) {
  const total = rows.reduce((s, r) => s + r.count, 0);
  if (total === 0) return <div className="state">Цуцлалт байхгүй</div>;
  const sorted = [...rows].sort((x, y) => y.count - x.count);
  return (
    <div className="table-wrap">
      <table className="an-table">
        <tbody>
          {sorted.map((c) => (
            <tr key={c.by ?? 'x'}>
              <td style={{ width: '30%' }}>{CANCEL_BY[c.by ?? ''] ?? c.by ?? 'Тодорхойгүй'}</td>
              <td><div className="an-hbar"><i style={{ width: `${(c.count / sorted[0].count) * 100}%` }} /></div></td>
              <td className="num nowrap" style={{ width: 96 }}><strong>{c.count}</strong> <span className="muted">· {pctOf(c.count, total)}%</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FleetTable({ a }: { a: Analytics }) {
  const of = (list: { vehicleClass: string; count: number }[], c: string) => list.find((x) => x.vehicleClass === c)?.count ?? 0;
  const rows = CLASSES.map((c) => ({ c, total: of(a.vehicles.byClass, c), online: of(a.vehicles.onlineByClass, c), engaged: of(a.vehicles.engagedByClass, c) }));
  const sum = (k: 'total' | 'online' | 'engaged') => rows.reduce((s, r) => s + r[k], 0);
  return (
    <>
      <div className="table-wrap">
        <table className="an-table">
          <thead><tr><th>Ангилал</th><th className="num">Бүртгэлтэй</th><th className="num">Одоо сул</th><th className="num">Аялалд</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.c} className={r.total === 0 ? 'an-zero' : ''}>
                <td><ClassName code={r.c} /></td>
                <td className="num"><strong>{r.total}</strong></td>
                <td className="num">{r.online}</td>
                <td className="num">{r.engaged}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td>Нийт</td><td className="num">{sum('total')}</td><td className="num">{sum('online')}</td><td className="num">{sum('engaged')}</td></tr></tfoot>
        </table>
      </div>
      <div className="an-notes">
        <Link to="/drivers" className={a.drivers.inactive14d ? 'warn' : ''}><strong>{a.drivers.inactive14d}</strong> жолооч 14 хоног апп нээгээгүй</Link>
        <Link to="/complaints" className={a.complaintsOpen ? 'warn' : ''}><strong>{a.complaintsOpen}</strong> нээлттэй гомдол</Link>
      </div>
    </>
  );
}

function AcceptanceTable({ rows }: { rows: Analytics['drivers']['acceptance'] }) {
  if (rows.length === 0) return <div className="state">Энэ хугацаанд санал илгээгдээгүй</div>;
  return (
    <div className="table-wrap">
      <table className="an-table">
        <thead><tr><th>Жолооч</th><th className="num" title="Зөвшөөрсөн">Авсан</th><th className="num">Татгалзсан</th><th className="num" title="Хариу өгөөгүй — хугацаа дууссан">Хариугүй</th><th className="num">Хүлээн авалт</th></tr></thead>
        <tbody>
          {rows.map((d) => {
            const total = d.accepted + d.rejected + d.ignored;
            const p = total ? Math.round((d.accepted / total) * 100) : 0;
            return (
              <tr key={d.driverId}>
                <td>
                  <Link className="link" to={`/drivers?driver=${d.driverId}`}>{d.name ?? 'Нэргүй'}</Link>
                  <div className="meta">{phone(d.phone)} · <Badge status={d.tier === 'DIAMOND' ? 'APPROVED' : d.tier === 'PLATINUM' ? 'PENDING' : 'NONE'} label={tierLabel[d.tier]} /></div>
                </td>
                <td className="num">{d.accepted}</td>
                <td className="num">{d.rejected}</td>
                <td className="num">{d.ignored}</td>
                <td className="num"><span className={p < 50 ? 'neg' : p >= 80 ? 'pos' : ''}>{p}%</span><div className="meta">{total} саналаас</div></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* ---------------- Халуун газрууд ---------------- */

/** Хотоос хол (туршилтын, эсвэл хот хоорондын) цэг — газрын зургийн харагдацыг эвдэхгүйн тулд тусад нь тэмдэглэнэ */
const farFromCity = (p: { lat: number; lng: number }) => Math.abs(p.lat - UB.lat) > 1.5 || Math.abs(p.lng - UB.lng) > 2.5;

function HotList({ areas }: { areas: Analytics['hotAreas'] }) {
  if (areas.length === 0) return <div className="state" style={{ marginTop: 12 }}>Энэ хугацаанд дуудлага ирээгүй</div>;
  const max = areas[0].requests;
  return (
    <div className="table-wrap" style={{ marginTop: 12 }}>
      <table className="an-table">
        <tbody>
          {areas.slice(0, 8).map((h, i) => (
            <tr key={i}>
              <td className="muted" style={{ width: 24 }}>{i + 1}</td>
              <td>
                <a className="link" target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${h.lat},${h.lng}`} title="Google Maps дээр нээх">
                  {h.address?.trim() || `${h.lat.toFixed(4)}, ${h.lng.toFixed(4)}`} ↗
                </a>
                {farFromCity(h) && <div className="meta">Улаанбаатараас гадна — газрын зурагт багтаагаагүй</div>}
                <div className="an-hbar"><i style={{ width: `${(h.requests / max) * 100}%` }} /></div>
              </td>
              <td className="num nowrap" style={{ width: 90 }}><strong>{h.requests}</strong> <span className="muted">дуудлага</span></td>
            </tr>
          ))}
        </tbody>
      </table>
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
      mapRef.current = L.map(ref.current, { zoomControl: true, attributionControl: true }).setView([UB.lat, UB.lng], 12);
      mapRef.current.attributionControl.setPrefix(false);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(mapRef.current);
    }
    const map = mapRef.current;
    const layer = L.layerGroup().addTo(map);
    const max = Math.max(1, ...areas.map((a) => a.requests));
    for (const a of areas) {
      L.circleMarker([a.lat, a.lng], { radius: 8 + (a.requests / max) * 22, color: '#e0453a', weight: 1, fillColor: '#e0453a', fillOpacity: 0.35 })
        .bindTooltip(`${a.address?.trim() ? `${a.address} · ` : ''}${a.requests} дуудлага`).addTo(layer);
    }
    for (const z of zones) {
      L.circle([z.lat, z.lng], { radius: z.radiusM, color: z.source === 'manual' ? '#00a86b' : '#f5a524', weight: 2, fillOpacity: 0.08, dashArray: z.source === 'auto' ? '6 6' : undefined })
        .bindTooltip(z.source === 'manual' ? `${z.name ?? 'Эрэлтийн бүс'} ×${z.multiplier}` : `Халуун бүс (одоо): ${z.count} дуудлага`).addTo(layer);
    }
    // Хотоос хол ганц цэг (ж: туршилтын дуудлага) бүх зургийг дэлхийн хэмжээнд жижигрүүлдэг байсан — хотын цэгүүдэд л тааруулна
    const near = areas.filter((a) => !farFromCity(a));
    const fit = near.length ? near : areas;
    if (fit.length) map.fitBounds(fit.map((a) => [a.lat, a.lng] as [number, number]), { padding: [30, 30], maxZoom: 14 });
    return () => { layer.remove(); };
  }, [areas, zones]);

  return <div ref={ref} style={{ height: 320, borderRadius: 12, border: '1px solid var(--line)', overflow: 'hidden' }} />;
}
