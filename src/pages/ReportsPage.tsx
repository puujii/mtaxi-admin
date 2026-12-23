import { useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, downloadFile } from '../api/client';
import { useAsync } from '../api/hooks';
import type {
  CancellationReport, ClassReportRow, ComplaintsReport, DriverReportRow, HoursReport, PassengerReportRow, PaymentReportRow, PeriodRow, ReportBase, ReportKind,
} from '../api/types';
import { AsyncState, Badge, DateRange, StatCard, presetRange } from '../components/ui';
import { ClassCar, ClassName } from '../components/ClassCar';
import { cancelledByLabel, complaintTypeLabel, day, dt, mnt, paymentMethodLabel, phone, tierLabel, vehicleClassLabel, weekdayLabel, VEHICLE_CLASSES } from '../components/format';
import AnalyticsPage from './AnalyticsPage';

type Tab = 'overview' | ReportKind;
const TABS: Array<[Tab, string, string]> = [
  ['overview', 'Тойм', 'Машин, жолооч, аялал, халуун газрууд'],
  ['period', 'Хугацаагаар', 'Өдөр / 7 хоног / сараар аялал, орлого, шимтгэл'],
  ['drivers', 'Жолоочоор', 'Жолооч бүрийн аялал, орлого, шимтгэл, хүлээн авалт, онлайн цаг'],
  ['classes', 'Ангиллаар', 'Ангилал тус бүрийн харьцуулалт'],
  ['payments', 'Төлбөрөөр', 'Бэлэн, QPay, карт, хэтэвч — төлөгдсөн, хүлээгдэж буй'],
  ['cancellations', 'Цуцлалт', 'Хэн, ямар шалтгаанаар, аль шатанд'],
  ['passengers', 'Зорчигчоор', 'Идэвхтэй зорчигчид, зарцуулалт, шинэ хэрэглэгч'],
  ['hours', 'Цагийн ачаалал', 'Гараг × цагийн дуудлагын зураглал'],
  ['complaints', 'Гомдол', 'Төрөл, шийдвэрлэлтийн хугацаа, гомдол ихтэй жолооч'],
];
const CLASSES = VEHICLE_CLASSES;
const STAGE: Record<string, string> = { REQUESTED: 'Жолооч томилогдохоос өмнө', ACCEPTED: 'Жолооч хүлээж авсны дараа', ARRIVED: 'Жолооч ирсний дараа' };

/** Тайлан — олон төрлийн тайланг нэг хуудаснаас, огнооны хүрээ + CSV */
export default function ReportsPage() {
  const [params, setParams] = useSearchParams();
  const [tab, setTabState] = useState<Tab>((params.get('tab') as Tab) || 'overview');
  const setTab = (t: Tab) => { setTabState(t); const n = new URLSearchParams(params); n.set('tab', t); setParams(n, { replace: true }); };
  const [range, setRange] = useState(presetRange('month'));
  const [group, setGroup] = useState<'day' | 'week' | 'month'>('day');
  const [cls, setCls] = useState('');
  const sub = TABS.find((t) => t[0] === tab)?.[2];

  return (
    <>
      <h1 className="page-title">Тайлан</h1>
      <p className="page-sub">{sub}</p>

      <div className="report-tabs">
        {TABS.map(([k, label]) => <button key={k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>{label}</button>)}
      </div>

      {tab === 'overview' ? (
        <AnalyticsPage embedded />
      ) : (
        <>
          <div className="toolbar">
            <DateRange from={range.from} to={range.to} onChange={setRange} />
            {tab === 'period' && (
              <select value={group} onChange={(e) => setGroup(e.target.value as typeof group)}>
                <option value="day">Өдрөөр</option>
                <option value="week">7 хоногоор</option>
                <option value="month">Сараар</option>
              </select>
            )}
            {tab !== 'classes' && tab !== 'complaints' && (
              <select value={cls} onChange={(e) => setCls(e.target.value)}>
                <option value="">Бүх ангилал</option>
                {CLASSES.map((c) => <option key={c} value={c}>{vehicleClassLabel[c]}</option>)}
              </select>
            )}
            <div className="spacer" />
            <button
              className="sm"
              onClick={() => void downloadFile(`/admin/reports/${tab}/export.csv?${new URLSearchParams({ from: range.from, to: range.to, group, ...(cls ? { vehicleClass: cls } : {}) })}`, `moriflex-${tab}-${range.from}-${range.to}.csv`)}
            >
              CSV татах
            </button>
          </div>
          {/* key — таб солиход өмнөх төрлийн өгөгдлөөр зурахгүй, шинээр ачаална */}
          <Report key={tab} kind={tab} from={range.from} to={range.to} group={group} vehicleClass={cls} />
        </>
      )}
    </>
  );
}

function Report({ kind, from, to, group, vehicleClass }: { kind: ReportKind; from: string; to: string; group: string; vehicleClass: string }) {
  const data = useAsync(
    () => api.get<ReportBase<Record<string, unknown>>>(`/admin/reports/${kind}`, { from, to, group, vehicleClass: vehicleClass || undefined }),
    [kind, from, to, group, vehicleClass],
  );
  return (
    <AsyncState loading={data.loading} error={data.error}>
      {data.data && data.data.kind === kind && (
        <div className={data.refreshing ? 'dim' : ''}>
          {kind === 'period' && <PeriodReport r={data.data as unknown as ReportBase<PeriodRow>} />}
          {kind === 'drivers' && <DriversReport r={data.data as unknown as ReportBase<DriverReportRow>} />}
          {kind === 'classes' && <ClassesReport r={data.data as unknown as ReportBase<ClassReportRow>} />}
          {kind === 'payments' && <PaymentsReport r={data.data as unknown as ReportBase<PaymentReportRow>} />}
          {kind === 'cancellations' && <CancellationsReport r={data.data as unknown as CancellationReport} />}
          {kind === 'passengers' && <PassengersReport r={data.data as unknown as ReportBase<PassengerReportRow>} />}
          {kind === 'hours' && <HoursReportView r={data.data as unknown as HoursReport} />}
          {kind === 'complaints' && <ComplaintsReportView r={data.data as unknown as ComplaintsReport} />}
        </div>
      )}
    </AsyncState>
  );
}

const pct = (n: number | null | undefined) => (n == null ? '—' : `${n}%`);
const num = (n: number | null | undefined) => (n == null ? '—' : n.toLocaleString('en-US'));
const Empty = ({ text = 'Энэ хугацаанд өгөгдөл байхгүй' }: { text?: string }) => <div className="state">{text}</div>;

/** Хүснэгтийн доод нийлбэр мөр */
function Totals({ cells }: { cells: ReactNode[] }) {
  return <tfoot><tr>{cells.map((c, i) => <td key={i} className={i === 0 ? '' : 'num'}>{c}</td>)}</tr></tfoot>;
}

/** Энгийн хэвтээ баганан харьцуулалт */
function HBar({ value, max, label }: { value: number; max: number; label?: string }) {
  return (
    <div className="hbar">
      <div className="bar" style={{ width: `${max ? Math.max(2, (value / max) * 100) : 0}%`, maxWidth: 160 }} />
      <span className="muted nowrap">{label ?? num(value)}</span>
    </div>
  );
}

function PeriodReport({ r }: { r: ReportBase<PeriodRow> }) {
  const t = r.totals;
  if (r.items.length === 0) return <Empty />;
  const maxRev = Math.max(1, ...r.items.map((i) => i.revenue));
  const label = (p: string) => (r.group === 'month' ? p.slice(0, 7) : r.group === 'week' ? `${day(p)} ~` : day(p));
  return (
    <>
      <div className="cards" style={{ marginBottom: 20 }}>
        <StatCard label="Дуудлага" value={num(t.requested)} />
        <StatCard label="Дууссан" value={<>{num(t.completed)} <span className="meta">{t.requested ? Math.round(((t.completed ?? 0) / t.requested) * 100) : 0}%</span></>} />
        <StatCard label="Орлого" value={mnt(t.revenue)} />
        <StatCard label="Шимтгэл" value={mnt(t.commission)} />
        <StatCard label="Дундаж үнэ" value={mnt(t.completed ? Math.round((t.revenue ?? 0) / t.completed) : 0)} />
        <StatCard label="Нийт зай" value={`${num(t.distanceKm)} км`} />
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Хугацаа</th><th className="num">Дуудлага</th><th className="num">Дууссан</th><th className="num">Цуцлагдсан</th><th className="num">Жолооч олдоогүй</th><th className="num">Гүйцэтгэл</th><th>Орлого</th><th className="num">Шимтгэл</th><th className="num">Дундаж үнэ</th><th className="num">Зай</th><th className="num">Хүлээлт</th><th className="num">Гарын мөнгө</th><th className="num">Зорчигч</th></tr></thead>
          <tbody>
            {r.items.map((i) => (
              <tr key={i.period}>
                <td className="nowrap"><strong>{label(i.period)}</strong></td>
                <td className="num">{num(i.requested)}</td>
                <td className="num pos">{num(i.completed)}</td>
                <td className={`num ${i.cancelled ? 'neg' : ''}`}>{num(i.cancelled)}</td>
                <td className={`num ${i.noDrivers ? 'warn-text' : ''}`}>{num(i.noDrivers)}</td>
                <td className="num">{pct(i.completionRate)}</td>
                <td><HBar value={i.revenue} max={maxRev} label={mnt(i.revenue)} /></td>
                <td className="num">{mnt(i.commission)}</td>
                <td className="num">{mnt(i.avgFare)}</td>
                <td className="num">{i.distanceKm} км</td>
                <td className="num">{mnt(i.waitingFee)}</td>
                <td className="num">{mnt(i.tips)}</td>
                <td className="num">{num(i.passengers)}</td>
              </tr>
            ))}
          </tbody>
          <Totals cells={['Нийт', num(t.requested), num(t.completed), num(t.cancelled), num(t.noDrivers), pct(t.requested ? Math.round(((t.completed ?? 0) / t.requested) * 100) : 0), mnt(t.revenue), mnt(t.commission), mnt(t.completed ? Math.round((t.revenue ?? 0) / t.completed) : 0), `${num(t.distanceKm)} км`, mnt(t.waitingFee), mnt(t.tips), '']} />
        </table>
      </div>
    </>
  );
}

type SortDir = 'asc' | 'desc';
function useSort<T>(rows: T[], initial: keyof T) {
  const [key, setKey] = useState<keyof T>(initial);
  const [dir, setDir] = useState<SortDir>('desc');
  const sorted = [...rows].sort((a, b) => {
    const x = a[key]; const y = b[key];
    const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''));
    return dir === 'asc' ? c : -c;
  });
  const toggle = (k: keyof T) => { if (k === key) setDir(dir === 'asc' ? 'desc' : 'asc'); else { setKey(k); setDir('desc'); } };
  const Th = ({ k, children, className }: { k: keyof T; children: ReactNode; className?: string }) => (
    <th className={`${className ?? ''} clickable`} onClick={() => toggle(k)} title="Эрэмбэлэх" style={{ cursor: 'pointer', userSelect: 'none' }}>
      {children}{key === k ? (dir === 'asc' ? ' ↑' : ' ↓') : ''}
    </th>
  );
  return { sorted, Th };
}

function DriversReport({ r }: { r: ReportBase<DriverReportRow> }) {
  const { sorted, Th } = useSort(r.items, 'completed');
  const t = r.totals;
  if (r.items.length === 0) return <Empty text="Энэ хугацаанд аялал хийсэн жолооч байхгүй" />;
  return (
    <>
      <div className="cards" style={{ marginBottom: 20 }}>
        <StatCard label="Идэвхтэй жолооч" value={r.items.length} />
        <StatCard label="Дууссан аялал" value={num(t.completed)} />
        <StatCard label="Орлого" value={mnt(t.revenue)} />
        <StatCard label="Шимтгэл" value={mnt(t.commission)} />
        <StatCard label="Онлайн цаг" value={`${num(t.onlineHours)} ц`} />
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <Th k="name">Жолооч</Th><Th k="completed" className="num">Дууссан</Th><Th k="cancelledByDriver" className="num">Өөрөө цуцалсан</Th>
              <Th k="revenue" className="num">Орлого</Th><Th k="avgFare" className="num">Дундаж</Th><Th k="commission" className="num">Шимтгэл</Th><Th k="earning" className="num">Цэвэр</Th>
              <Th k="distanceKm" className="num">Зай</Th><Th k="acceptRate" className="num">Хүлээн авалт</Th><Th k="rating" className="num">Үнэлгээ</Th><Th k="onlineHours" className="num">Онлайн</Th><Th k="tripsPerHour" className="num">Цагт</Th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((d) => (
              <tr key={d.driverId}>
                <td>
                  <Link className="link" to={`/drivers?driver=${d.driverId}`}>{d.name ?? 'Нэргүй'}</Link>
                  <div className="muted">{phone(d.phone)} · <Badge status={d.tier === 'DIAMOND' ? 'APPROVED' : d.tier === 'PLATINUM' ? 'PENDING' : 'NONE'} label={tierLabel[d.tier]} /></div>
                </td>
                <td className="num"><strong>{d.completed}</strong></td>
                <td className={`num ${d.cancelledByDriver ? 'neg' : ''}`}>{d.cancelledByDriver}</td>
                <td className="num">{mnt(d.revenue)}</td>
                <td className="num">{mnt(d.avgFare)}</td>
                <td className="num">{mnt(d.commission)}</td>
                <td className="num">{mnt(d.earning)}</td>
                <td className="num">{d.distanceKm} км</td>
                <td className={`num ${d.acceptRate != null && d.acceptRate < 50 ? 'neg' : d.acceptRate != null && d.acceptRate >= 80 ? 'pos' : ''}`}>{pct(d.acceptRate)}<div className="meta">{d.offers} санал</div></td>
                <td className="num">{d.rating != null ? `⭐ ${d.rating.toFixed(1)}` : '—'}{d.ratingCount ? <div className="meta">{d.ratingCount}</div> : null}</td>
                <td className="num">{d.onlineHours} ц</td>
                <td className="num">{d.tripsPerHour ?? '—'}</td>
              </tr>
            ))}
          </tbody>
          <Totals cells={['Нийт', num(t.completed), num(t.cancelledByDriver), mnt(t.revenue), '', mnt(t.commission), mnt(t.earning), `${num(t.distanceKm)} км`, '', '', `${num(t.onlineHours)} ц`, '']} />
        </table>
      </div>
    </>
  );
}

function ClassesReport({ r }: { r: ReportBase<ClassReportRow> }) {
  if (r.items.length === 0) return <Empty />;
  const maxRev = Math.max(1, ...r.items.map((i) => i.revenue));
  const t = r.totals;
  return (
    <>
      <div className="cards" style={{ marginBottom: 20 }}>
        {r.items.map((c) => (
          <div className="card has-car" key={c.vehicleClass}>
            <ClassCar code={c.vehicleClass} width={56} className="corner" />
            <div className="label">{vehicleClassLabel[c.vehicleClass] ?? c.vehicleClass}</div>
            <div className="value">{mnt(c.revenue)}</div>
            <div className="meta">{c.completed} аялал · {c.vehicles} машин · машинд {c.tripsPerVehicle} аялал</div>
          </div>
        ))}
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Ангилал</th><th className="num">Машин</th><th className="num">Дуудлага</th><th className="num">Дууссан</th><th className="num">Цуцлагдсан</th><th className="num">Жолооч олдоогүй</th><th className="num">Гүйцэтгэл</th><th>Орлого</th><th className="num">Дундаж үнэ</th><th className="num">Дундаж зай</th><th className="num">Дундаж хугацаа</th><th className="num">Эрэлтийн коэфф.</th></tr></thead>
          <tbody>
            {r.items.map((c) => (
              <tr key={c.vehicleClass}>
                <td><ClassName code={c.vehicleClass} strong /></td>
                <td className="num">{c.vehicles}</td>
                <td className="num">{c.requested}</td>
                <td className="num pos">{c.completed}</td>
                <td className={`num ${c.cancelled ? 'neg' : ''}`}>{c.cancelled}</td>
                <td className={`num ${c.noDrivers ? 'warn-text' : ''}`}>{c.noDrivers}</td>
                <td className="num">{pct(c.completionRate)}</td>
                <td><HBar value={c.revenue} max={maxRev} label={mnt(c.revenue)} /></td>
                <td className="num">{mnt(c.avgFare)}</td>
                <td className="num">{c.avgDistanceKm} км</td>
                <td className="num">{c.avgDurationMin} мин</td>
                <td className="num">{c.surgeTrips}</td>
              </tr>
            ))}
          </tbody>
          <Totals cells={['Нийт', num(t.vehicles), num(t.requested), num(t.completed), num(t.cancelled), num(t.noDrivers), '', mnt(t.revenue), '', '', '', num(t.surgeTrips)]} />
        </table>
      </div>
    </>
  );
}

function PaymentsReport({ r }: { r: ReportBase<PaymentReportRow> }) {
  if (r.items.length === 0) return <Empty text="Энэ хугацаанд дууссан аялал байхгүй" />;
  const t = r.totals;
  return (
    <>
      <div className="cards" style={{ marginBottom: 20 }}>
        <StatCard label="Нийт дүн" value={mnt(t.amount)} />
        <StatCard label="Төлөгдсөн" value={<>{mnt(t.paidAmount)} <span className="meta">{num(t.paid)} аялал</span></>} />
        <StatCard label="Хүлээгдэж буй" value={<span className={t.pendingAmount ? 'warn-text' : ''}>{mnt(t.pendingAmount)}</span>} />
        <StatCard label="Амжилтгүй / буцаасан" value={`${num(t.failed)} / ${num(t.refunded)}`} />
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Төлбөрийн арга</th><th className="num">Аялал</th><th>Дүн</th><th className="num">Хувь</th><th className="num">Төлсөн</th><th className="num">Төлсөн дүн</th><th className="num">Хүлээгдэж буй</th><th className="num">Хүлээгдэж буй дүн</th><th className="num">Амжилтгүй</th><th className="num">Буцаасан</th></tr></thead>
          <tbody>
            {r.items.map((p) => (
              <tr key={p.method}>
                <td><strong>{paymentMethodLabel[p.method] ?? p.method}</strong></td>
                <td className="num">{p.trips}</td>
                <td><HBar value={p.amount} max={t.amount ?? 1} label={mnt(p.amount)} /></td>
                <td className="num">{pct(p.share)}</td>
                <td className="num pos">{p.paid}</td>
                <td className="num">{mnt(p.paidAmount)}</td>
                <td className={`num ${p.pending ? 'warn-text' : ''}`}>{p.pending}</td>
                <td className="num">{mnt(p.pendingAmount)}</td>
                <td className={`num ${p.failed ? 'neg' : ''}`}>{p.failed}</td>
                <td className="num">{p.refunded}</td>
              </tr>
            ))}
          </tbody>
          <Totals cells={['Нийт', num(t.trips), mnt(t.amount), '100%', num(t.paid), mnt(t.paidAmount), num(t.pending), mnt(t.pendingAmount), num(t.failed), num(t.refunded)]} />
        </table>
      </div>
      <p className="muted" style={{ fontSize: 12 }}>Бэлэн төлбөрийн "хүлээгдэж буй" = жолооч аппдаа "бэлнээр авсан" гэж тэмдэглээгүй аялал.</p>
    </>
  );
}

function CancellationsReport({ r }: { r: CancellationReport }) {
  const t = r.totals as { count: number; allTrips: number; rate: number };
  if (!t.count) return <Empty text="Энэ хугацаанд цуцлалт байхгүй" />;
  const maxWho = Math.max(1, ...r.byWho.map((w) => w.count));
  return (
    <>
      <div className="cards" style={{ marginBottom: 20 }}>
        <StatCard label="Цуцлагдсан" value={<>{num(t.count)} <span className="meta">бүх дуудлагын {t.rate}%</span></>} />
        {r.byWho.map((w) => <StatCard key={w.by} label={cancelledByLabel[w.by]?.replace(' цуцалсан', '') ?? w.by} value={<>{w.count} <span className="meta">{Math.round((w.count / t.count) * 100)}%</span></>} />)}
        <StatCard label="Хураамж авсан" value={mnt(r.feesCollected)} />
      </div>
      <div className="dash-grid">
        <div className="table-wrap">
          <table>
            <thead><tr><th>Хэн</th><th>Шалтгаан</th><th className="num">Тоо</th><th className="num">Хувь</th></tr></thead>
            <tbody>
              {r.items.map((i, idx) => (
                <tr key={idx}>
                  <td className="nowrap">{cancelledByLabel[i.by]?.replace(' цуцалсан', '') ?? i.by}</td>
                  <td>{i.reason}</td>
                  <td className="num"><strong>{i.count}</strong></td>
                  <td className="num">{pct(i.share)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <div className="panel">
            <div className="field-label">Хэнээс</div>
            {r.byWho.map((w) => (
              <div key={w.by} className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                <span>{cancelledByLabel[w.by] ?? w.by}</span>
                <HBar value={w.count} max={maxWho} label={`${w.count} · хураамж ${mnt(w.fee)}`} />
              </div>
            ))}
          </div>
          <div className="panel">
            <div className="field-label">Аль шатанд</div>
            {r.byStage.map((s) => (
              <div key={s.stage} className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                <span>{STAGE[s.stage] ?? s.stage}</span>
                <HBar value={s.count} max={Math.max(1, ...r.byStage.map((x) => x.count))} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

function PassengersReport({ r }: { r: ReportBase<PassengerReportRow> }) {
  const { sorted, Th } = useSort(r.items, 'completed');
  const t = r.totals;
  if (r.items.length === 0) return <Empty text="Энэ хугацаанд захиалга өгсөн зорчигч байхгүй" />;
  return (
    <>
      <div className="cards" style={{ marginBottom: 20 }}>
        <StatCard label="Зорчигч" value={num(t.passengers)} />
        <StatCard label="Шинэ зорчигч" value={<>{num(t.newPassengers)} <span className="meta">энэ хугацаанд бүртгүүлсэн</span></>} />
        <StatCard label="Дууссан аялал" value={num(t.completed)} />
        <StatCard label="Зарцуулсан" value={mnt(t.spent)} />
        <StatCard label="Хөнгөлөлт" value={mnt(t.discount)} />
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr><Th k="name">Зорчигч</Th><Th k="registeredAt">Бүртгүүлсэн</Th><Th k="completed" className="num">Дууссан</Th><Th k="cancelled" className="num">Цуцалсан</Th><Th k="spent" className="num">Зарцуулсан</Th><Th k="avgFare" className="num">Дундаж</Th><Th k="discount" className="num">Хөнгөлөлт</Th><Th k="lastTripAt">Сүүлийн аялал</Th></tr></thead>
          <tbody>
            {sorted.map((p) => (
              <tr key={p.userId}>
                <td>
                  <Link className="link" to={`/trips?q=${p.phone}`}>{p.name ?? 'Нэргүй'}</Link>
                  {p.isNew && <Badge status="APPROVED" label="шинэ" />}
                  <div className="muted">{phone(p.phone)}</div>
                </td>
                <td className="nowrap muted">{day(p.registeredAt)}</td>
                <td className="num"><strong>{p.completed}</strong></td>
                <td className={`num ${p.cancelled ? 'neg' : ''}`}>{p.cancelled}</td>
                <td className="num">{mnt(p.spent)}</td>
                <td className="num">{mnt(p.avgFare)}</td>
                <td className="num">{mnt(p.discount)}</td>
                <td className="nowrap muted">{dt(p.lastTripAt)}</td>
              </tr>
            ))}
          </tbody>
          <Totals cells={['Нийт', '', num(t.completed), num(t.cancelled), mnt(t.spent), '', mnt(t.discount), '']} />
        </table>
      </div>
      {r.items.length >= 200 && <p className="muted" style={{ fontSize: 12 }}>Эхний 200 зорчигч харагдаж байна — бүгдийг CSV-ээр татна уу.</p>}
    </>
  );
}

function HoursReportView({ r }: { r: HoursReport }) {
  const t = r.totals;
  if (!t.requested) return <Empty />;
  const max = Math.max(1, ...r.matrix.flatMap((m) => m.hours.map((h) => h.requested)));
  const peakHour = [...r.byHour].sort((a, b) => b.requested - a.requested)[0];
  const peakDow = [...r.byDow].sort((a, b) => b.requested - a.requested)[0];
  const worstNoDriver = [...r.byHour].sort((a, b) => b.noDrivers - a.noDrivers)[0];
  return (
    <>
      <div className="cards" style={{ marginBottom: 20 }}>
        <StatCard label="Дуудлага" value={num(t.requested)} />
        <StatCard label="Ачаалал ихтэй цаг" value={`${peakHour.hour}:00–${peakHour.hour + 1}:00`} />
        <StatCard label="Ачаалал ихтэй гараг" value={weekdayLabel[peakDow.dow - 1]} />
        <StatCard label="Жолооч дутагдсан цаг" value={worstNoDriver.noDrivers ? `${worstNoDriver.hour}:00 (${worstNoDriver.noDrivers})` : '—'} />
      </div>
      <div className="panel">
        <div className="field-label">Гараг × цаг (УБ цагаар) — өнгө тод байх тусам дуудлага их</div>
        <div className="heatmap">
          <div />
          {Array.from({ length: 24 }, (_, h) => <div key={h} className="hm-label">{h}</div>)}
          {r.matrix.map((m) => (
            <div key={m.dow} style={{ display: 'contents' }}>
              <div className="hm-label">{weekdayLabel[m.dow - 1]}</div>
              {m.hours.map((c, h) => (
                <div
                  key={h}
                  className="hm-cell"
                  title={`${weekdayLabel[m.dow - 1]} ${h}:00 — ${c.requested} дуудлага, ${c.completed} дууссан${c.noDrivers ? `, ${c.noDrivers} жолооч олдоогүй` : ''}`}
                  style={{ background: c.requested ? `rgba(255,128,0,${0.15 + 0.85 * (c.requested / max)})` : undefined }}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="dash-grid">
        <div className="table-wrap">
          <table>
            <thead><tr><th>Цаг</th><th>Дуудлага</th><th className="num">Дууссан</th><th className="num">Жолооч олдоогүй</th></tr></thead>
            <tbody>
              {r.byHour.filter((h) => h.requested > 0).map((h) => (
                <tr key={h.hour}><td className="nowrap">{h.hour}:00</td><td><HBar value={h.requested} max={Math.max(1, ...r.byHour.map((x) => x.requested))} /></td><td className="num">{h.completed}</td><td className={`num ${h.noDrivers ? 'warn-text' : ''}`}>{h.noDrivers}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Гараг</th><th>Дуудлага</th><th className="num">Дууссан</th><th className="num">Жолооч олдоогүй</th></tr></thead>
            <tbody>
              {r.byDow.map((d) => (
                <tr key={d.dow}><td>{weekdayLabel[d.dow - 1]}</td><td><HBar value={d.requested} max={Math.max(1, ...r.byDow.map((x) => x.requested))} /></td><td className="num">{d.completed}</td><td className={`num ${d.noDrivers ? 'warn-text' : ''}`}>{d.noDrivers}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function ComplaintsReportView({ r }: { r: ComplaintsReport }) {
  const t = r.totals as { total: number; open: number; resolved: number; avgResolveHours: number | null };
  if (!t.total) return <Empty text="Энэ хугацаанд гомдол ирээгүй" />;
  return (
    <>
      <div className="cards" style={{ marginBottom: 20 }}>
        <StatCard label="Нийт гомдол" value={num(t.total)} />
        <StatCard label="Нээлттэй" value={<span className={t.open ? 'warn-text' : ''}>{num(t.open)}</span>} />
        <StatCard label="Шийдвэрлэсэн" value={num(t.resolved)} />
        <StatCard label="Дундаж шийдвэрлэлт" value={t.avgResolveHours != null ? `${t.avgResolveHours} ц` : '—'} />
      </div>
      <div className="dash-grid">
        <div className="table-wrap">
          <table>
            <thead><tr><th>Төрөл</th><th className="num">Нийт</th><th className="num">Нээлттэй</th><th className="num">Шийдвэрлэсэн</th></tr></thead>
            <tbody>
              {r.items.map((i) => (
                <tr key={i.type}><td>{complaintTypeLabel[i.type] ?? i.type}</td><td className="num"><strong>{i.total}</strong></td><td className={`num ${i.open ? 'warn-text' : ''}`}>{i.open}</td><td className="num">{i.resolved}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Гомдол ихтэй жолооч</th><th className="num">Гомдол</th><th className="num">Нээлттэй</th></tr></thead>
            <tbody>
              {r.drivers.length === 0 && <tr><td colSpan={3} className="muted">Жолоочид хамаарах гомдол байхгүй</td></tr>}
              {r.drivers.map((d) => (
                <tr key={d.driverId}>
                  <td><Link className="link" to={`/drivers?driver=${d.driverId}`}>{d.name ?? 'Нэргүй'}</Link><div className="muted">{phone(d.phone)}</div></td>
                  <td className="num"><strong>{d.count}</strong></td>
                  <td className={`num ${d.open ? 'warn-text' : ''}`}>{d.open}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
