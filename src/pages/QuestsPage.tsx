import { Fragment, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, api } from '../api/client';
import { useAsync } from '../api/hooks';
import type { Quest, QuestDetail, QuestMilestone, QuestSummary } from '../api/types';
import { AsyncState, Badge } from '../components/ui';
import { ClassCar } from '../components/ClassCar';
import { dt, mnt, phone, tierLabel, vehicleClassLabel, VEHICLE_CLASSES } from '../components/format';

type State = Quest['state'];
const STATE_LABEL: Record<State, string> = { UPCOMING: 'Удахгүй', ACTIVE: 'Явагдаж байна', ENDED: 'Дууссан' };
const STATE_TONE: Record<State, string> = { UPCOMING: 'PENDING', ACTIVE: 'APPROVED', ENDED: 'NONE' };
const CLASSES = VEHICLE_CLASSES;
const TIERS = ['SILVER', 'PLATINUM', 'DIAMOND'];
const WEEKDAYS = ['Ня', 'Да', 'Мя', 'Лх', 'Пү', 'Ба', 'Бя'];

const ubTime = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { timeZone: 'Asia/Ulaanbaatar', hour: '2-digit', minute: '2-digit' });
const ubDay = (iso: string) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Asia/Ulaanbaatar' });
const sameDay = (q: { startsAt: string; endsAt: string }) => ubDay(q.startsAt) === ubDay(q.endsAt);
/** "11.16 Да" — энэ оных биш бол оноо урд нь (УБ-ын цагаар; УБ зуны цаггүй тул +8 тогтмол) */
const dayLabel = (iso: string) => {
  const d = ubDay(iso);
  const md = d.slice(5).replace('-', '.');
  const wd = WEEKDAYS[new Date(new Date(iso).getTime() + 8 * 3600_000).getUTCDay()];
  return `${d.slice(0, 4) === ubDay(new Date().toISOString()).slice(0, 4) ? md : `${d.slice(0, 4)}.${md}`} ${wd}`;
};
const hours = (q: { startsAt: string; endsAt: string }) => `${ubTime(q.startsAt)}–${ubTime(q.endsAt)}`;
const windowLabel = (q: { startsAt: string; endsAt: string }) =>
  sameDay(q) ? `${dayLabel(q.startsAt)} · ${hours(q)}` : `${dayLabel(q.startsAt)} – ${dayLabel(q.endsAt)}`;
const milestoneLabel = (ms: QuestMilestone[]) => ms.map((m, i) => `${m.trips} аялал → ${i === 0 ? '' : '+'}${mnt(m.bonus)}`).join(' · ');
const total = (ms: QuestMilestone[]) => ms.reduce((s, m) => s + m.bonus, 0);
const scopeLabel = (q: { vehicleClasses: string[]; tiers: string[] }) =>
  [q.vehicleClasses.length ? q.vehicleClasses.map((c) => vehicleClassLabel[c] ?? c).join(', ') : 'Бүх ангилал',
    q.tiers.length ? q.tiers.map((t) => tierLabel[t]).join(', ') : 'бүх зэрэглэл'].join(' · ');

const span = (ms: number) => {
  const m = Math.max(1, Math.round(ms / 60_000));
  if (m < 60) return `${m} мин`;
  if (m < 1440) return `${Math.floor(m / 60)} ц${m % 60 ? ` ${m % 60} мин` : ''}`;
  return `${Math.round(m / 1440)} өдөр`;
};
/** Мөрийн доорх "хэзээ" тайлбар: эхлэхэд / дуусахад хэр үлдсэн */
const timing = (q: { state: State; startsAt: string; endsAt: string }) =>
  q.state === 'UPCOMING' ? `эхлэхэд ${span(new Date(q.startsAt).getTime() - Date.now())}`
    : q.state === 'ACTIVE' ? `дуусахад ${span(new Date(q.endsAt).getTime() - Date.now())}`
      : null;

/** Өдөр бүрийн цуврал (`seriesKey`) нэг бүлэг; ганц урамшуулал өөрөө бүлэг */
interface Group { key: string; days: Quest[]; rep: Quest; state: State }
const RANK: Record<State, number> = { ACTIVE: 0, UPCOMING: 1, ENDED: 2 };
function groupQuests(items: Quest[]): Group[] {
  const map = new Map<string, Quest[]>();
  for (const q of items) {
    const k = q.seriesKey ?? q.id;
    const list = map.get(k);
    if (list) list.push(q); else map.set(k, [q]);
  }
  const groups = [...map.entries()].map(([key, list]) => {
    const days = [...list].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    // Бүлгийг төлөөлөх өдөр: явагдаж буй → хамгийн ойрын удахгүй → хамгийн сүүлд дууссан
    const rep = days.find((d) => d.state === 'ACTIVE') ?? days.find((d) => d.state === 'UPCOMING') ?? days[days.length - 1];
    return { key, days, rep, state: rep.state };
  });
  // Хийх ажилтай нь дээр: явагдаж буй → удахгүй (ойр нь эхэнд) → дууссан (шинэ нь эхэнд)
  return groups.sort((a, b) => RANK[a.state] - RANK[b.state]
    || (a.state === 'ENDED' ? b.rep.endsAt.localeCompare(a.rep.endsAt) : a.rep.startsAt.localeCompare(b.rep.startsAt)));
}

/** Жолоочийн урамшуулал (DiDi Rewards): хугацаанд N аялалд X₮ — үүсгэх, явц, тооцооны дүн */
export default function QuestsPage() {
  const [state, setState] = useState<'' | State>('');
  const list = useAsync(() => api.get<{ items: Quest[]; summary: QuestSummary }>('/admin/quests', state ? { state } : undefined), [state]);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Quest | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const items = list.data?.items ?? [];
  const sum = list.data?.summary;
  const groups = groupQuests(items);
  const rate = sum && sum.participants > 0 ? Math.round((sum.received / sum.participants) * 100) : null;

  const toggleExpand = (key: string) => setExpanded((s) => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n; });

  const toggle = async (q: Quest) => {
    if (!q.isActive ? false : !confirm(`"${q.title}" (${windowLabel(q)}) урамшууллыг идэвхгүй болгох уу? Жолоочдод харагдахаа болино, тооцоо хийгдэхгүй.`)) return;
    setBusy(q.id);
    try {
      await api.patch(`/admin/quests/${q.id}`, { isActive: !q.isActive });
      await list.reload();
    } catch (e) {
      alert(e instanceof ApiError ? e.message : 'Өөрчилж чадсангүй');
    } finally {
      setBusy(null);
    }
  };

  const remove = async (q: Quest) => {
    if (!confirm(`"${q.title}" (${windowLabel(q)}) урамшууллыг устгах уу?`)) return;
    setBusy(q.id);
    try {
      await api.delete(`/admin/quests/${q.id}`);
      await list.reload();
    } catch (e) {
      alert(e instanceof ApiError ? e.message : 'Устгаж чадсангүй');
    } finally {
      setBusy(null);
    }
  };

  const notify = async (q: Quest) => {
    if (!confirm(`"${q.title}" урамшууллыг бүх тохирох жолоочид push-аар илгээх үү?`)) return;
    setBusy(q.id);
    try {
      const r = await api.post<{ drivers: number; sent: number }>(`/admin/quests/${q.id}/notify`, {});
      alert(`${r.drivers} жолоочоос ${r.sent} төхөөрөмжид илгээлээ`);
    } catch (e) {
      alert(e instanceof ApiError ? e.message : 'Илгээж чадсангүй');
    } finally {
      setBusy(null);
    }
  };

  const milestones = (q: Quest) => (
    <>
      <div>{q.milestones.map((m, i) => <span className="q-ms" key={i}><b>{m.trips}</b> аялал → {i === 0 ? '' : '+'}{mnt(m.bonus)}</span>)}</div>
      {q.milestones.length > 1 && <div className="meta">бүгдийг биелүүлбэл {mnt(total(q.milestones))}</div>}
      <div className="meta">
        {q.minAcceptanceRate == null && q.minCompletionRate == null ? 'нэмэлт шалгуургүй'
          : [q.minAcceptanceRate != null ? `хүлээн авалт ≥${q.minAcceptanceRate}%` : '', q.minCompletionRate != null ? `гүйцэтгэл ≥${q.minCompletionRate}%` : ''].filter(Boolean).join(' · ')}
      </div>
    </>
  );
  const stateCell = (q: Quest) => (
    <>
      <Badge status={STATE_TONE[q.state]} label={STATE_LABEL[q.state]} />
      {!q.isActive && <div className="meta neg">идэвхгүй болгосон</div>}
      {q.isActive && timing(q) && <div className="meta">{timing(q)}</div>}
      {q.state === 'ENDED' && q.isActive && !q.settledAt && <div className="meta">тооцоо хүлээж байна</div>}
    </>
  );
  /** Биелүүлсэн / оролцсон — тооцоо хийгдсэн бол дүн, явагдаж байвал амьд оролцогчид */
  const resultCell = (r: { settled: boolean; participants: number; received: number; live: number | null }) => {
    if (r.settled) {
      return r.participants === 0 ? <span className="muted">оролцсон жолоочгүй</span> : (
        <>
          <strong>{r.received}</strong> <span className="muted">/ {r.participants} жолооч</span>
          <div className="meta">{r.received === 0 ? 'хэн ч зорилтод хүрээгүй' : `${Math.round((r.received / r.participants) * 100)}% нь биелүүлсэн`}</div>
        </>
      );
    }
    if (r.live != null) return <><strong>{r.live}</strong> <span className="muted">жолооч</span><div className="meta">одоо оролцож байна</div></>;
    return <span className="muted">—</span>;
  };
  const actions = (q: Quest) => (
    <div className="q-actions" onClick={(e) => e.stopPropagation()}>
      {q.isActive && q.state !== 'ENDED' && <button className="sm" disabled={busy === q.id} title="Тохирох жолоочдод мэдэгдэл илгээх" onClick={() => void notify(q)}>Push</button>}
      {!q.settledAt && <button className="sm" disabled={busy === q.id} onClick={() => setEditing(q)}>Засах</button>}
      {!q.settledAt && <button className="sm" disabled={busy === q.id} onClick={() => void toggle(q)}>{q.isActive ? 'Зогсоох' : 'Идэвхжүүлэх'}</button>}
      {!q.settledAt && <button className="sm danger" disabled={busy === q.id} onClick={() => void remove(q)}>Устгах</button>}
    </div>
  );

  /** Ганц урамшуулал эсвэл цувралын нэг өдөр — мөр дээр дарахад явц/тооцооны дэлгэрэнгүй */
  const questRow = (q: Quest, asDay: boolean) => (
    <tr key={q.id} className={`clickable qst-${q.state.toLowerCase()} ${q.isActive ? '' : 'q-off'} ${asDay ? 'q-day' : ''}`} onClick={() => setOpenId(q.id)}>
      <td>
        {asDay ? <span className="q-title">{dayLabel(q.startsAt)}</span> : (
          <>
            <div className="q-title">{q.title}</div>
            <div className="meta">{scopeLabel(q)}</div>
          </>
        )}
      </td>
      <td className="nowrap">
        {sameDay(q) ? <>{asDay ? null : <div>{dayLabel(q.startsAt)}</div>}<div className={asDay ? '' : 'meta'}>{hours(q)}</div></>
          : <><div>{dayLabel(q.startsAt)} – {dayLabel(q.endsAt)}</div><div className="meta">{span(new Date(q.endsAt).getTime() - new Date(q.startsAt).getTime())}</div></>}
      </td>
      <td>{milestones(q)}</td>
      <td>{stateCell(q)}</td>
      <td className="nowrap">{resultCell({ settled: !!q.settledAt, participants: q.participants, received: q.received, live: q.liveDrivers })}</td>
      <td className="num">{q.paid ? <strong>{mnt(q.paid)}</strong> : <span className="muted">—</span>}</td>
      <td className="nowrap">{actions(q)}</td>
    </tr>
  );

  /** Өдөр бүрийн цуврал — нэг мөр; дарахад өдрүүд нь задарна */
  const seriesRows = (g: Group) => {
    const open = expanded.has(g.key);
    const first = g.days[0];
    const last = g.days[g.days.length - 1];
    const done = g.days.filter((d) => d.state === 'ENDED').length;
    const settled = g.days.filter((d) => d.settledAt);
    const sameHours = g.days.every((d) => hours(d) === hours(g.rep));
    return (
      <Fragment key={g.key}>
        <tr className={`clickable q-series qst-${g.state.toLowerCase()} ${g.days.some((d) => d.isActive) ? '' : 'q-off'}`} onClick={() => toggleExpand(g.key)} aria-expanded={open}>
          <td>
            <div className="q-title"><span className={`q-caret ${open ? 'open' : ''}`}>▸</span>{g.rep.title}</div>
            <div className="meta" style={{ paddingLeft: 18 }}>{scopeLabel(g.rep)}</div>
          </td>
          <td>
            <div className="nowrap">{dayLabel(first.startsAt)} – {dayLabel(last.startsAt)}</div>
            <div className="meta nowrap">өдөр бүр {sameHours ? hours(g.rep) : '(цаг нь өдрөөр өөр)'}</div>
            <div className="meta">{g.days.length} өдөр</div>
          </td>
          <td>{milestones(g.rep)}</td>
          <td>
            <Badge status={STATE_TONE[g.state]} label={STATE_LABEL[g.state]} />
            <div className="meta">{g.state === 'ENDED' ? `${g.days.length} өдөр бүгд дууссан` : `${g.days.length} өдрөөс ${done} дууссан`}</div>
            {g.state !== 'ENDED' && g.rep.isActive && timing(g.rep) && <div className="meta">{g.state === 'UPCOMING' ? 'дараагийнх ' : 'өнөөдрийнх '}{timing(g.rep)}</div>}
          </td>
          <td className="nowrap">
            {resultCell({
              settled: settled.length > 0,
              participants: settled.reduce((s, d) => s + d.participants, 0),
              received: settled.reduce((s, d) => s + d.received, 0),
              live: g.rep.liveDrivers,
            })}
          </td>
          <td className="num">{g.days.some((d) => d.paid) ? <strong>{mnt(g.days.reduce((s, d) => s + d.paid, 0))}</strong> : <span className="muted">—</span>}</td>
          <td className="nowrap">
            <div className="q-actions">
              <button className="sm">{open ? 'Хураах' : `Өдрүүд (${g.days.length})`}</button>
            </div>
          </td>
        </tr>
        {open && [...g.days].reverse().map((d) => questRow(d, true))}
      </Fragment>
    );
  };

  const TABS: [('' | State), string, string][] = [['', 'Бүгд', ''], ['ACTIVE', 'Явагдаж буй', 'qst-active'], ['UPCOMING', 'Удахгүй', 'qst-upcoming'], ['ENDED', 'Дууссан', 'qst-ended']];

  return (
    <>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div>
          <h1 className="page-title">Жолоочийн урамшуулал</h1>
          <p className="page-sub">Тогтоосон хугацаанд зорилтот тооны аялал хийсэн жолоочид нэмэгдэл олгоно. Жолоочийн аппын «Урамшуулал» хэсэгт харагдаж, хугацаа дуусмагц дүн нь дэвтэрт автоматаар орно.</p>
        </div>
        <div className="spacer" />
        <button className="sm" style={{ flex: 'none' }} onClick={() => void list.reload()}>Шинэчлэх</button>
        <button className="primary" style={{ flex: 'none', whiteSpace: 'nowrap' }} onClick={() => setCreating(true)}>+ Шинэ урамшуулал</button>
      </div>

      <div className="cards" style={{ marginBottom: 16 }}>
        <button className={`card kpi-button ${state === 'ACTIVE' ? 'active' : ''}`} onClick={() => setState(state === 'ACTIVE' ? '' : 'ACTIVE')}>
          <div className="label">Явагдаж буй</div>
          <div className="value">{sum?.groups.ACTIVE ?? '…'}</div>
          <div className="meta">{sum && sum.groups.ACTIVE === 0 ? 'одоо идэвхтэй урамшуулал алга' : 'жолооч нар одоо оролцож байна'}</div>
        </button>
        <button className={`card kpi-button ${state === 'UPCOMING' ? 'active' : ''}`} onClick={() => setState(state === 'UPCOMING' ? '' : 'UPCOMING')}>
          <div className="label">Удахгүй эхлэх</div>
          <div className="value">{sum?.groups.UPCOMING ?? '…'}</div>
          <div className="meta">{sum?.nextStartsAt ? `хамгийн ойр: ${dayLabel(sum.nextStartsAt)} ${ubTime(sum.nextStartsAt)}` : 'товлосон урамшуулал алга'}</div>
        </button>
        <div className="card">
          <div className="label">Биелүүлэлт</div>
          <div className="value">{sum ? (rate == null ? '—' : `${rate}%`) : '…'}</div>
          <div className="meta">{sum ? (sum.participants === 0 ? 'тооцоо хийгдсэн оролцогч алга' : `нийт ${sum.participants} оролцооноос ${sum.received} нь зорилтод хүрсэн`) : ''}</div>
        </div>
        <div className="card">
          <div className="label">Олгосон нийт</div>
          <div className="value">{sum ? mnt(sum.paid) : '…'}</div>
          <div className="meta">{sum?.awaitingSettlement ? `${sum.awaitingSettlement} урамшууллын тооцоо хүлээгдэж байна` : 'жолоочийн дэвтэрт орсон'}</div>
        </div>
      </div>

      <div className="status-tabs">
        {TABS.map(([v, l, cls]) => (
          <button key={v} className={`${state === v ? 'active' : ''} ${cls}`} onClick={() => setState(v)}>
            {cls && <i className="st-dot" />}{l}<span className="n">{sum ? (v === '' ? sum.groups.all : sum.groups[v]) : '…'}</span>
          </button>
        ))}
      </div>

      <AsyncState
        loading={list.loading}
        error={list.error}
        empty={groups.length === 0}
        emptyText={state === 'ACTIVE' ? 'Одоо явагдаж буй урамшуулал алга' : state === 'UPCOMING' ? 'Товлосон урамшуулал алга — «+ Шинэ урамшуулал» дарж үүсгэнэ' : state === 'ENDED' ? 'Дууссан урамшуулал алга' : 'Урамшуулал хараахан үүсгээгүй — «+ Шинэ урамшуулал» дарж эхэлнэ'}
      >
        <div className={`table-wrap ${list.refreshing ? 'dim' : ''}`}>
          <table className="quests-table">
            <thead>
              <tr>
                <th>Урамшуулал</th>
                <th>Хэзээ (УБ цагаар)</th>
                <th>Нөхцөл</th>
                <th>Төлөв</th>
                <th title="Зорилтод хүрч нэмэгдэл авсан / тухайн хугацаанд дуудлага авсан жолооч">Биелүүлсэн</th>
                <th className="num">Олгосон</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (g.days.length > 1 ? seriesRows(g) : questRow(g.rep, false)))}
            </tbody>
          </table>
        </div>
        <div className="meta" style={{ marginTop: 8 }}>
          Мөр дээр дарж жолооч бүрийн явц, тооцооны дүнг харна. Өдөр бүрийн урамшуулал нэг мөрөөр нэгтгэгдсэн — дарахад өдрүүд нь задарна.
          {items.length >= 200 && ' Сүүлийн 200 өдрийн урамшуулал харагдаж байна.'}
        </div>
      </AsyncState>

      {creating && <QuestFormDrawer onClose={() => setCreating(false)} onSaved={() => { setCreating(false); void list.reload(); }} />}
      {editing && <QuestFormDrawer quest={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void list.reload(); }} />}
      {openId && <DetailDrawer id={openId} onClose={() => setOpenId(null)} />}
    </>
  );
}

/* ---------------- Үүсгэх / засах ---------------- */

const today = () => new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);

/** Серверийн автомат гарчигтай ижил — хуучин гарчиг автомат байсан бол засахад талбарыг хоосон үлдээж дахин үүсгүүлнэ */
const autoTitleOf = (daily: boolean, startDay: string, endDay: string, from: string, to: string, ms: QuestMilestone[]) => {
  const top = ms[ms.length - 1];
  if (!top) return '';
  return daily
    ? `${from}–${to} хооронд ${top.trips} аялалд нэмэлт ${mnt(total(ms))}`
    : `${startDay.slice(5).replace('-', '.')}–${endDay.slice(5).replace('-', '.')} хооронд ${top.trips} аялалд нэмэлт ${mnt(total(ms))}`;
};

/** `quest` өгвөл засах горим: тооцоо хийгдээгүй урамшууллын цонх, шатлал, шалгуур, гарчгийг өөрчилнө */
function QuestFormDrawer({ quest, onClose, onSaved }: { quest?: Quest; onClose: () => void; onSaved: () => void }) {
  const editing = Boolean(quest);
  const initDaily = quest ? Boolean(quest.seriesKey) : true;
  const [mode, setMode] = useState<'DAILY' | 'PERIOD'>(initDaily ? 'DAILY' : 'PERIOD');
  const [startDay, setStartDay] = useState(quest ? ubDay(quest.startsAt) : today());
  const [endDay, setEndDay] = useState(quest ? ubDay(quest.endsAt) : today());
  const [windowFrom, setWindowFrom] = useState(quest ? ubTime(quest.startsAt) : '05:00');
  const [windowTo, setWindowTo] = useState(quest ? ubTime(quest.endsAt) : '09:00');
  const [milestones, setMilestones] = useState<{ trips: string; bonus: string }[]>(
    quest ? quest.milestones.map((m) => ({ trips: String(m.trips), bonus: String(m.bonus) })) : [{ trips: '8', bonus: '45000' }],
  );
  const [minDar, setMinDar] = useState(quest?.minAcceptanceRate == null ? '' : String(quest.minAcceptanceRate));
  const [minDcr, setMinDcr] = useState(quest?.minCompletionRate == null ? '' : String(quest.minCompletionRate));
  const [classes, setClasses] = useState<string[]>(quest?.vehicleClasses ?? []);
  const [tiers, setTiers] = useState<string[]>(quest?.tiers ?? []);
  const [title, setTitle] = useState(() => {
    if (!quest) return '';
    const auto = autoTitleOf(initDaily, ubDay(quest.startsAt), ubDay(quest.endsAt), ubTime(quest.startsAt), ubTime(quest.endsAt), quest.milestones);
    return quest.title === auto ? '' : quest.title;
  });
  const [notify, setNotify] = useState(!editing);
  const [applyToSeries, setApplyToSeries] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ms = milestones.map((m) => ({ trips: Number(m.trips), bonus: Number(m.bonus) }));
  const msValid = ms.length > 0 && ms.every((m) => Number.isInteger(m.trips) && m.trips > 0 && Number.isInteger(m.bonus) && m.bonus >= 100)
    && ms.every((m, i) => i === 0 || m.trips > ms[i - 1].trips);
  const rangeValid = startDay <= endDay && (mode === 'PERIOD' || windowFrom < windowTo);
  const valid = msValid && rangeValid;
  const days = Math.round((new Date(endDay).getTime() - new Date(startDay).getTime()) / 86400_000) + 1;
  const top = ms[ms.length - 1];
  const preview = !msValid ? '' : autoTitleOf(mode === 'DAILY', startDay, endDay, windowFrom, windowTo, ms);

  const toggleIn = (list: string[], v: string, set: (x: string[]) => void) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const submit = async () => {
    if (!valid) { setError('Шатлал өсөх дарааллаар, хугацаа зөв байх ёстой'); return; }
    setSaving(true);
    setError(null);
    try {
      const body = {
        title: title.trim() || undefined,
        startDay, endDay,
        // Засахад хугацаатай урамшууллын цагийг ч хадгална (үүсгэхэд сервер 00:00–23:59 гэж авна)
        ...(mode === 'DAILY' || editing ? { windowFrom, windowTo } : {}),
        milestones: ms,
        minAcceptanceRate: minDar === '' ? null : Number(minDar),
        minCompletionRate: minDcr === '' ? null : Number(minDcr),
        vehicleClasses: classes,
        tiers,
      };
      if (quest) await api.put(`/admin/quests/${quest.id}`, { ...body, applyToSeries });
      else await api.post('/admin/quests', { ...body, notify });
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : editing ? 'Хадгалж чадсангүй' : 'Үүсгэж чадсангүй');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer narrow" onClick={(e) => e.stopPropagation()}>
        <div className="toolbar">
          <strong style={{ fontSize: 18 }}>{editing ? 'Урамшуулал засах' : 'Шинэ урамшуулал'}</strong>
          <div className="spacer" />
          <button className="sm" onClick={onClose}>Хаах</button>
        </div>

        <div className="form">
          <label>
            Төрөл
            <select value={mode} disabled={editing} onChange={(e) => setMode(e.target.value as 'DAILY' | 'PERIOD')}>
              <option value="DAILY">Өдөр бүрийн цагийн цонх (ж: 05:00–09:00-д 8 аялал)</option>
              <option value="PERIOD">Хугацаатай (ж: 7 хоногт 40 аялал)</option>
            </select>
          </label>

          <div className="row" style={{ gap: 10 }}>
            <label style={{ flex: 1 }}>
              Эхлэх өдөр
              <input type="date" value={startDay} onChange={(e) => setStartDay(e.target.value)} />
            </label>
            <label style={{ flex: 1 }}>
              Дуусах өдөр
              <input type="date" value={endDay} min={startDay} onChange={(e) => setEndDay(e.target.value)} />
            </label>
          </div>

          {mode === 'DAILY' && (
            <div className="row" style={{ gap: 10 }}>
              <label style={{ flex: 1 }}>
                Цонх эхлэх (УБ)
                <input type="time" value={windowFrom} onChange={(e) => setWindowFrom(e.target.value)} />
              </label>
              <label style={{ flex: 1 }}>
                Цонх дуусах (УБ)
                <input type="time" value={windowTo} onChange={(e) => setWindowTo(e.target.value)} />
              </label>
            </div>
          )}
          {!editing && mode === 'DAILY' && days > 1 && <div className="muted" style={{ fontSize: 12 }}>{days} өдөр тус бүрд тусдаа урамшуулал үүснэ</div>}
          {editing && quest?.state === 'ACTIVE' && <div className="muted" style={{ fontSize: 12 }}>Явагдаж байгаа урамшуулал — тооцоо цонх дуусахад шинэ шатлал, шалгуураар хийгдэнэ</div>}

          <div>
            <div className="field-label">Шатлал — аялалын тоо хүрэхэд олгох нэмэгдэл (нийлбэр = дээд урамшуулал)</div>
            {milestones.map((m, i) => (
              <div className="row" key={i} style={{ gap: 8, marginBottom: 6 }}>
                <input type="number" min={1} placeholder="аялал" value={m.trips} style={{ width: 90 }}
                  onChange={(e) => setMilestones(milestones.map((x, j) => (j === i ? { ...x, trips: e.target.value } : x)))} />
                <span className="muted">аялалд</span>
                <input type="number" min={100} step={1000} placeholder="₮" value={m.bonus} style={{ width: 120 }}
                  onChange={(e) => setMilestones(milestones.map((x, j) => (j === i ? { ...x, bonus: e.target.value } : x)))} />
                <span className="muted">₮{i > 0 ? ' нэмж' : ''}</span>
                <div className="spacer" />
                {milestones.length > 1 && <button className="sm" onClick={() => setMilestones(milestones.filter((_, j) => j !== i))}>−</button>}
              </div>
            ))}
            {milestones.length < 6 && (
              <button className="sm" onClick={() => setMilestones([...milestones, { trips: String((top?.trips || 0) + 5), bonus: '' }])}>+ Шатлал нэмэх</button>
            )}
          </div>

          <div className="row" style={{ gap: 10 }}>
            <label style={{ flex: 1 }}>
              Хүлээн авалт ≥ % (хоосон = шаардахгүй)
              <input type="number" min={0} max={100} value={minDar} onChange={(e) => setMinDar(e.target.value)} placeholder="ж: 50" />
            </label>
            <label style={{ flex: 1 }}>
              Гүйцэтгэл ≥ % (хоосон = шаардахгүй)
              <input type="number" min={0} max={100} value={minDcr} onChange={(e) => setMinDcr(e.target.value)} placeholder="ж: 75" />
            </label>
          </div>

          <div>
            <div className="field-label">Ангилал (сонгоогүй = бүгд)</div>
            <div className="chips">
              {CLASSES.map((c) => (
                <button key={c} className={`chip with-car ${classes.includes(c) ? 'active' : ''}`} onClick={() => toggleIn(classes, c, setClasses)}><ClassCar code={c} width={34} />{vehicleClassLabel[c]}</button>
              ))}
            </div>
          </div>
          <div>
            <div className="field-label">Зэрэглэл (сонгоогүй = бүгд)</div>
            <div className="chips">
              {TIERS.map((t) => (
                <button key={t} className={`chip ${tiers.includes(t) ? 'active' : ''}`} onClick={() => toggleIn(tiers, t, setTiers)}>{tierLabel[t]}</button>
              ))}
            </div>
          </div>

          <label>
            Гарчиг (хоосон бол автоматаар)
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={preview || 'ж: Өглөөний урамшуулал'} />
          </label>

          {!editing && (
            <label className="row" style={{ gap: 8, cursor: 'pointer' }}>
              <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
              Үүсгэмэгц тохирох жолоочдод push илгээх
            </label>
          )}
          {editing && quest?.seriesKey && (
            <label className="row" style={{ gap: 8, cursor: 'pointer' }}>
              <input type="checkbox" checked={applyToSeries} onChange={(e) => setApplyToSeries(e.target.checked)} />
              Цувралын тооцоо хийгдээгүй бусад өдрүүдэд ч ижил цонх, шатлал, шалгуур хэрэглэх
            </label>
          )}

          <div className="panel" style={{ marginBottom: 0 }}>
            <div className="muted">Жолоочид харагдах</div>
            <div><strong>{title.trim() || preview || '—'}</strong></div>
            {msValid && <div className="muted" style={{ fontSize: 12 }}>{milestoneLabel(ms)}</div>}
          </div>

          {error && <div className="state error" style={{ padding: 8 }}>{error}</div>}
          <button className="primary" disabled={saving || !valid} onClick={() => void submit()}>
            {saving ? 'Хадгалж байна...' : editing ? 'Хадгалах' : mode === 'DAILY' && days > 1 ? `${days} урамшуулал үүсгэх` : 'Урамшуулал үүсгэх'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Дэлгэрэнгүй ---------------- */

function DetailDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const d = useAsync(() => api.get<QuestDetail>(`/admin/quests/${id}`), [id]);
  const q = d.data;
  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="toolbar">
          <strong style={{ fontSize: 18 }}>{q?.title ?? 'Урамшуулал'}</strong>
          <div className="spacer" />
          <button className="sm" onClick={() => void d.reload()}>Шинэчлэх</button>
          <button className="sm" onClick={onClose}>Хаах</button>
        </div>
        <AsyncState loading={d.loading} error={d.error}>
          {q && (
            <>
              <div className="kv-grid" style={{ marginBottom: 16 }}>
                <div><div className="label">Хугацаа (УБ)</div><div>{windowLabel(q)}</div></div>
                <div><div className="label">Төлөв</div><div><Badge status={STATE_TONE[q.state]} label={STATE_LABEL[q.state]} />{q.settledAt ? <span className="muted"> · тооцсон {dt(q.settledAt)}</span> : ''}</div></div>
                <div><div className="label">Шатлал</div><div>{milestoneLabel(q.milestones)}</div></div>
                <div><div className="label">Шалгуур</div><div>{q.minAcceptanceRate != null ? `Хүлээн авалт ≥${q.minAcceptanceRate}% ` : ''}{q.minCompletionRate != null ? `Гүйцэтгэл ≥${q.minCompletionRate}%` : ''}{q.minAcceptanceRate == null && q.minCompletionRate == null ? 'шалгуургүй' : ''}</div></div>
                <div><div className="label">Хамрах хүрээ</div><div>{scopeLabel(q)}</div></div>
                <div>
                  <div className="label">{q.settledAt ? 'Үр дүн' : 'Одоогийн байдлаар'}</div>
                  <div>
                    {q.rows.length === 0 ? 'оролцсон жолоочгүй' : (
                      <>
                        <strong>{q.rows.filter((r) => r.bonus > 0 && r.reason !== 'REQUIREMENTS').length}</strong> / {q.rows.length} жолооч зорилтод хүрсэн
                        {' · '}{q.settledAt ? 'олгосон' : 'олгох төлөвтэй'} <strong>{mnt(q.rows.filter((r) => (q.settledAt ? r.status === 'RECEIVED' : r.reason !== 'REQUIREMENTS')).reduce((s, r) => s + r.bonus, 0))}</strong>
                      </>
                    )}
                  </div>
                </div>
              </div>
              {!q.isActive && <div className="state error" style={{ padding: 10, marginBottom: 12 }}>Идэвхгүй болгосон — жолоочдод харагдахгүй, тооцоо хийгдэхгүй.</div>}
              <h2 className="page-title" style={{ fontSize: 16, marginBottom: 8 }}>
                {q.settledAt ? `Тооцооны дүн (${q.rows.length} жолооч)` : `Амьд явц (${q.rows.length} жолооч аялал хийсэн)`}
              </h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>Жолооч</th><th className="num">Аялал</th><th className="num">Хүлээн авалт</th><th className="num">Гүйцэтгэл</th><th className="num">Урамшуулал</th><th>Дүн</th></tr>
                  </thead>
                  <tbody>
                    {q.rows.map((r) => (
                      <tr key={r.driver.id}>
                        <td>
                          <Link className="link" to={`/drivers?driver=${r.driver.id}`}>{r.driver.user.name ?? 'Нэргүй'}</Link>
                          <div className="muted" style={{ fontSize: 12 }}>{phone(r.driver.user.phone)} · {tierLabel[r.driver.tier]}</div>
                        </td>
                        <td className="num"><strong>{r.trips}</strong> / {q.milestones[q.milestones.length - 1]?.trips}</td>
                        <td className="num">{r.acceptanceRate == null ? '—' : `${r.acceptanceRate}%`}</td>
                        <td className="num">{r.completionRate == null ? '—' : `${r.completionRate}%`}</td>
                        <td className="num">{r.bonus ? mnt(r.bonus) : '—'}</td>
                        <td>
                          {r.status === 'RECEIVED' && <span className="pos">Дэвтэрт орсон</span>}
                          {r.status === 'NOT_MET' && <span className="neg">{r.reason === 'REQUIREMENTS' ? 'Шалгуур хангаагүй' : 'Зорилт биелээгүй'}</span>}
                          {r.status === null && (r.reason === 'REQUIREMENTS' ? <span className="neg">шалгуур дутуу</span> : <span className="muted">явагдаж байна</span>)}
                        </td>
                      </tr>
                    ))}
                    {q.rows.length === 0 && <tr><td colSpan={6} className="muted">{q.state === 'UPCOMING' ? 'Хараахан эхлээгүй' : 'Энэ хугацаанд аялал хийсэн жолооч алга'}</td></tr>}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </AsyncState>
      </div>
    </div>
  );
}
