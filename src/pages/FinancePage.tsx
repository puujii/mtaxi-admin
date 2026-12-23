import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError, api } from '../api/client';
import { useAsync } from '../api/hooks';
import type { DriverLedger, LedgerEntry, PayoutRequest, Settlement } from '../api/types';
import { AsyncState, Badge } from '../components/ui';
import { dateInput, downloadCsv, dt, ledgerReasonLabel, mnt, phone, signedMnt } from '../components/format';

const daysAgo = (n: number) => new Date(Date.now() - n * 86400_000);
type Range = 'today' | 'week' | 'month' | '';
type SortKey = 'balance' | 'commission' | 'earning' | 'topup' | 'payout' | 'name';
type SortDir = 'asc' | 'desc';
/** Багана анх сонгоход: үлдэгдэл — өртэй нь эхэндээ; мөнгөн дүн — их нь эхэндээ; нэр — А-аас */
const DEFAULT_DIR: Record<SortKey, SortDir> = { balance: 'asc', commission: 'desc', earning: 'desc', topup: 'desc', payout: 'desc', name: 'asc' };
/** 0-ийг бүдэг зураасаар — хүснэгтэд тоо байгаа нүд л нүдэнд тусна */
const amt = (n: number) => (n === 0 ? <span className="muted">—</span> : mnt(n));

export default function FinancePage() {
  const [params, setParams] = useSearchParams();
  const [from, setFrom] = useState(dateInput(daysAgo(7)));
  const [to, setTo] = useState(dateInput(new Date()));
  const [openDriver, setOpenDriver] = useState<string | null>(params.get('driver'));
  const [sort, setSort] = useState<SortKey>('balance');
  const [dir, setDir] = useState<SortDir>('asc');
  const [onlyBlocked, setOnlyBlocked] = useState(false);

  useEffect(() => {
    const next = new URLSearchParams(params);
    if (openDriver) next.set('driver', openDriver); else next.delete('driver');
    setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openDriver]);

  const report = useAsync(
    () => api.get<Settlement>('/admin/settlement', { from, to: `${to}T23:59:59.999` }),
    [from, to],
  );

  const range: Range = (() => {
    if (to !== dateInput(new Date())) return '';
    if (from === to) return 'today';
    if (from === dateInput(daysAgo(7))) return 'week';
    if (from === dateInput(daysAgo(30))) return 'month';
    return '';
  })();
  const applyRange = (r: Range) => {
    const today = dateInput(new Date());
    setTo(today);
    setFrom(r === 'today' ? today : r === 'week' ? dateInput(daysAgo(7)) : dateInput(daysAgo(30)));
  };

  // Хүснэгтийн утгууд (харагдах байдлаар): шимтгэл ба олголт эерэг тоогоор
  const value = (d: Settlement['drivers'][number], key: SortKey): number | string =>
    key === 'name' ? (d.name ?? d.phone)
      : key === 'commission' ? -d.commission
        : key === 'payout' ? Math.abs(d.payout)
          : d[key];
  const rows = (report.data?.drivers ?? [])
    .filter((d) => !onlyBlocked || d.balance < d.creditLimit)
    .sort((a, b) => {
      const x = value(a, sort), y = value(b, sort);
      const cmp = typeof x === 'string' ? x.localeCompare(String(y)) : x - (y as number);
      return dir === 'asc' ? cmp : -cmp;
    });

  const sortBy = (key: SortKey) => {
    if (key === sort) setDir(dir === 'asc' ? 'desc' : 'asc');
    else { setSort(key); setDir(DEFAULT_DIR[key]); }
  };
  const th = (key: SortKey, label: string, className = '', title = 'Дарж эрэмбэлнэ') => (
    <th
      className={`sortable ${sort === key ? 'sorted' : ''} ${className}`}
      onClick={() => sortBy(key)}
      title={title}
      aria-sort={sort === key ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      {label}<span className="sort-arrow">{sort === key ? (dir === 'asc' ? '▲' : '▼') : '↕'}</span>
    </th>
  );

  const exportCsv = () => {
    downloadCsv(
      `moriflex-tootsoo-${from}-${to}.csv`,
      ['Жолооч', 'Утас', 'Шимтгэл', 'Орлого', 'Цэнэглэлт', 'Олголт', 'Үлдэгдэл', 'Хязгаар', 'Банк', 'Данс', 'Данс эзэмшигч'],
      rows.map((d) => [d.name ?? '', d.phone, -d.commission, d.earning, d.topup, d.payout, d.balance, d.creditLimit, d.bankName ?? '', d.bankAccount ?? '', d.bankAccountName ?? '']),
    );
  };

  const t = report.data?.totals;
  const now = report.data?.now;
  const blockedCount = now?.blocked ?? report.data?.drivers.filter((d) => d.balance < d.creditLimit).length ?? 0;
  // Платформын орлого = жинхэнэ шимтгэл + аяллын үнэд нэмэгдэж авсан өмнөх цуцлалтын хураамж + гуравдагч системийн төлбөр
  const carried = t?.carriedFees ?? 0;
  const systemFees = t?.systemFees ?? 0;
  const pureCommission = t ? t.commissionIncome - carried - systemFees : 0;
  const fareBase = t ? t.gross - carried - systemFees : 0;

  return (
    <>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div>
          <h1 className="page-title">Жолоочийн санхүү</h1>
          <p className="page-sub">Шимтгэлийн тооцоо, жолооч бүрийн өр, авлага — мөр дээр дарж тооцоо хийнэ</p>
        </div>
        <div className="spacer" />
        <button className="sm" disabled={rows.length === 0} onClick={exportCsv}>CSV татах</button>
        <button className="sm" onClick={() => void report.reload()}>Шинэчлэх</button>
      </div>

      <AsyncState loading={report.loading} error={report.error}>
        {report.data && t && (
          <div className={report.refreshing ? 'dim' : ''}>
            {/* ---- 1. Одоогийн байдал: хугацаанаас үл хамаарна */}
            {now && (
              <>
                <div className="dash-head">Одоогийн байдал <span className="dash-head-note">бүх жолооч, яг одоо</span></div>
                <div className="kpi-grid" style={{ marginBottom: 6 }}>
                  <div className="kpi">
                    <div className="kpi-label">Жолооч нараас авах</div>
                    <div className={`kpi-value ${now.receivable > 0 ? 'warn-text' : ''}`}>{mnt(now.receivable)}</div>
                    <div className="kpi-sub">{now.debtors > 0 ? `${now.debtors} жолооч шимтгэлийн өртэй` : 'өртэй жолооч алга'}</div>
                  </div>
                  <div className="kpi">
                    <div className="kpi-label">Жолооч нарт шилжүүлэх</div>
                    <div className={`kpi-value ${now.payable > 0 ? 'pos' : ''}`}>{mnt(now.payable)}</div>
                    <div className="kpi-sub">{now.creditors > 0 ? `${now.creditors} жолоочийн цахим орлого` : 'шилжүүлэх дүн алга'}</div>
                  </div>
                  <button className={`kpi kpi-button ${onlyBlocked ? 'active' : ''}`} onClick={() => setOnlyBlocked(!onlyBlocked)} title="Дарж доорх хүснэгтийг шүүнэ">
                    <div className="kpi-label">Хязгаар хэтэрсэн</div>
                    <div className={`kpi-value ${blockedCount > 0 ? 'neg' : ''}`}>{blockedCount}</div>
                    <div className="kpi-sub">өр нь хязгаараас давж, ээлж эхлүүлж чадахгүй жолооч</div>
                  </button>
                </div>
              </>
            )}

            {/* ---- 2. Сонгосон хугацаа */}
            <div className="dash-head" style={{ flexWrap: 'wrap', rowGap: 8 }}>
              Хугацаагаар
              <div className="tabs" style={{ marginLeft: 6, textTransform: 'none', letterSpacing: 0 }}>
                {([['today', 'Өнөөдөр'], ['week', '7 хоног'], ['month', '30 хоног']] as const).map(([v, label]) => (
                  <button key={v} className={range === v ? 'active' : ''} onClick={() => applyRange(v)}>{label}</button>
                ))}
              </div>
              <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
              <span className="muted">—</span>
              <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
            </div>
            <div className="kpi-grid" style={{ marginBottom: 20 }}>
              <div className="kpi">
                <div className="kpi-label">Аяллын эргэлт</div>
                <div className="kpi-value">{mnt(t.gross)}</div>
                <div className="kpi-sub">{t.tripCount} дууссан аяллын нийт төлбөр</div>
              </div>
              <div className="kpi">
                <div className="kpi-label">Платформын орлого</div>
                <div className="kpi-value">{mnt(t.commissionIncome)}</div>
                <div className="kpi-sub">
                  шимтгэл {mnt(pureCommission)}{fareBase > 0 ? ` (${Math.round((pureCommission / fareBase) * 100)}%)` : ''}
                  {systemFees > 0 && <> + системийн төлбөр {mnt(systemFees)}</>}
                  {carried > 0 && <> + цуцлалтын хураамж {mnt(carried)}</>}
                </div>
              </div>
              <div className="kpi">
                <div className="kpi-label">Жолооч нарын цахим орлого</div>
                <div className="kpi-value">{mnt(t.earning)}</div>
                <div className="kpi-sub">QPay-ээр төлөгдсөн аяллаас шимтгэл хассан дүн</div>
              </div>
              <div className="kpi">
                <div className="kpi-label">Цэнэглэлт · олголт</div>
                <div className="kpi-value">{mnt(t.topup)}<span className="kpi-of"> · {mnt(Math.abs(t.payout))}</span></div>
                <div className="kpi-sub">жолооч данс цэнэглэсэн · платформ шилжүүлсэн</div>
              </div>
            </div>

            <div className="row" style={{ marginBottom: 10, alignItems: 'baseline' }}>
              <strong style={{ fontSize: 15 }}>Жолооч бүрээр</strong>
              <span className="muted">— {onlyBlocked ? `хязгаар хэтэрсэн ${rows.length} жолооч` : `энэ хугацаанд гүйлгээтэй эсвэл одоо үлдэгдэлтэй ${rows.length} жолооч`}</span>
              {onlyBlocked && <button className="sm" onClick={() => setOnlyBlocked(false)}>Шүүлтүүр арилгах</button>}
            </div>

            {rows.length === 0 ? (
              <div className="state">{onlyBlocked ? 'Хязгаар хэтэрсэн жолооч алга' : 'Гүйлгээ, үлдэгдэлтэй жолооч алга'}</div>
            ) : (
              <div className="table-wrap">
                <table className="finance-table">
                  <thead>
                    <tr>
                      {th('name', 'Жолооч')}
                      {th('commission', 'Шимтгэл', 'num', 'Бэлэн аяллаас платформд төлөх шимтгэл (+ цуцлалтын хураамж)')}
                      {th('earning', 'Цахим орлого', 'num', 'QPay-ээр төлөгдсөн аяллаас жолоочид ногдох дүн')}
                      {th('topup', 'Цэнэглэлт', 'num', 'Жолооч дансаа цэнэглэсэн / өрөө төлсөн')}
                      {th('payout', 'Олголт', 'num', 'Платформ жолоочид шилжүүлсэн')}
                      {th('balance', 'Одоогийн үлдэгдэл', 'num', 'Сөрөг = жолооч өртэй, эерэг = платформ өгөх ёстой')}
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((d) => {
                      const blocked = d.balance < d.creditLimit;
                      return (
                        <tr key={d.driverId} className={`clickable ${blocked ? 'fst-blocked' : d.balance < 0 ? 'fst-debt' : d.balance > 0 ? 'fst-credit' : ''}`} onClick={() => setOpenDriver(d.driverId)}>
                          <td>
                            <div><strong>{d.name ?? 'Нэргүй'}</strong></div>
                            <div className="muted">{phone(d.phone)}</div>
                          </td>
                          <td className="num">{amt(-d.commission)}</td>
                          <td className="num">{amt(d.earning)}</td>
                          <td className="num">{amt(d.topup)}</td>
                          <td className="num">{amt(Math.abs(d.payout))}</td>
                          <td className={`num nowrap ${blocked ? 'neg' : d.balance < 0 ? 'warn-text' : d.balance > 0 ? 'pos' : ''}`}>
                            {mnt(d.balance)}
                            <div className="meta">
                              {blocked ? `хязгаар ${mnt(Math.abs(d.creditLimit))} хэтэрсэн` : d.balance < 0 ? 'платформд өртэй' : d.balance > 0 ? 'жолоочид шилжүүлэх' : 'тэнцсэн'}
                            </div>
                            {/* Шилжүүлэх ёстой жолоочийн данс — байхгүй бол шилжүүлэх боломжгүйг шууд харуулна */}
                            {d.balance > 0 && (
                              d.bankAccount
                                ? <div className="meta" style={{ fontWeight: 400 }}>{d.bankName} · {d.bankAccount}</div>
                                : <div className="meta warn-text" style={{ fontWeight: 400 }}>данс бүртгээгүй</div>
                            )}
                          </td>
                          <td className="nowrap">
                            <button className="sm" onClick={(e) => { e.stopPropagation(); setOpenDriver(d.driverId); }}>Тооцоо хийх</button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </AsyncState>

      <PayoutsSection onChanged={() => void report.reload()} onOpenDriver={setOpenDriver} />

      {openDriver && (
        <LedgerDrawer
          driverId={openDriver}
          onClose={() => setOpenDriver(null)}
          onChanged={() => void report.reload()}
        />
      )}
    </>
  );
}

/** Нэг жолоочийн дэвтрийн түүх, зээлийн хязгаар, гараар засвар */
function LedgerDrawer({
  driverId,
  onClose,
  onChanged,
}: {
  driverId: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const ledger = useAsync(() => api.get<DriverLedger>(`/admin/drivers/${driverId}/ledger`), [driverId]);
  const [more, setMore] = useState<LedgerEntry[]>([]);
  const [cursor, setCursor] = useState<string | null | undefined>(undefined);
  const [loadingMore, setLoadingMore] = useState(false);

  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [limitEdit, setLimitEdit] = useState<string | null>(null);
  /** Өр төлөлт / олголтын дүн ба тайлбар — өгөгдөл ирэхэд бүтэн дүнгээр урьдчилан бөглөгдөнө */
  const [settleAmount, setSettleAmount] = useState('');
  const [settleNote, setSettleNote] = useState('');
  /** Гараар засвар: ховор хэрэглэгддэг тул анхдагчаар хураалттай; чиглэлийг товчоор сонгоно */
  const [showAdjust, setShowAdjust] = useState(false);
  const [adjustSign, setAdjustSign] = useState<1 | -1>(1);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Дахин ачаалахад нэмж татсан хуудсуудаа хаяна; тооцооны дүнг одоогийн үлдэгдлээр бөглөнө
  useEffect(() => {
    setMore([]); setCursor(undefined);
    const b = ledger.data?.driver.balance ?? 0;
    setSettleAmount(b === 0 ? '' : String(Math.abs(b)));
    setSettleNote('');
  }, [ledger.data]);

  const nextCursor = cursor === undefined ? ledger.data?.nextCursor : cursor;
  const entries = [...(ledger.data?.entries ?? []), ...more];

  const loadMore = async () => {
    if (!nextCursor) return;
    setLoadingMore(true);
    try {
      const page = await api.get<DriverLedger>(`/admin/drivers/${driverId}/ledger`, { cursor: nextCursor });
      setMore((m) => [...m, ...page.entries]);
      setCursor(page.nextCursor);
    } finally {
      setLoadingMore(false);
    }
  };

  const adjust = async () => {
    const abs = Number(amount);
    if (!Number.isInteger(abs) || abs <= 0) {
      setError('Дүн эерэг бүхэл тоо байна — нэмэх, хасахыг товчоор сонгоно');
      return;
    }
    const value = adjustSign * abs;
    if (note.trim().length < 3) {
      setError('Тайлбар заавал бичнэ');
      return;
    }
    if (!window.confirm(`${signedMnt(value)} дүнтэй засвар дэвтэрт бичих үү? Буцаах боломжгүй.`)) return;

    setSaving(true);
    setError(null);
    try {
      await api.post(`/admin/drivers/${driverId}/ledger/adjust`, { amount: value, note: note.trim() });
      setAmount('');
      setNote('');
      await ledger.reload();
      onChanged();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Засвар хийж чадсангүй');
    } finally {
      setSaving(false);
    }
  };

  /** Олголт (жолоочид шилжүүлсэн) / өр төлөлт (жолооч төлсөн) — дэвтэрт бичнэ, буцаахгүй */
  const settle = async (kind: 'payout' | 'collect') => {
    const d = ledger.data?.driver;
    if (!d) return;
    const value = Number(settleAmount);
    if (!Number.isInteger(value) || value < 100) { setError('Дүн 100₮-өөс багагүй бүхэл тоо байна'); return; }
    const question = kind === 'payout'
      ? `${d.user.name ?? 'Жолооч'}-д ${mnt(value)} шилжүүлснийг бүртгэх үү?`
      : `${d.user.name ?? 'Жолооч'} ${mnt(value)} өрөө төлснийг бүртгэх үү?`;
    if (!window.confirm(`${question} Дэвтэрт бичигдэх ба буцаах боломжгүй.`)) return;
    setSaving(true); setError(null);
    try {
      await api.post(`/admin/drivers/${driverId}/${kind}`, { amount: value, ...(settleNote.trim() ? { note: settleNote.trim() } : {}) });
      await ledger.reload();
      onChanged();
    } catch (e) { setError(e instanceof ApiError ? e.message : 'Бүртгэж чадсангүй'); } finally { setSaving(false); }
  };

  /** Хязгаарыг эерэг тоогоор оруулна ("өрийн дээд хэмжээ 50,000₮") — серверт сөрөг үлдэгдэл болж очно */
  const saveLimit = async () => {
    const value = Number(limitEdit);
    if (!Number.isInteger(value) || value < 0) {
      setError('Өрийн дээд хязгаар тэг эсвэл эерэг бүхэл тоо байна (ж: 50000)');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api.patch(`/admin/drivers/${driverId}/credit-limit`, { creditLimit: value === 0 ? 0 : -value });
      setLimitEdit(null);
      await ledger.reload();
      onChanged();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Хадгалж чадсангүй');
    } finally {
      setSaving(false);
    }
  };

  const d = ledger.data?.driver;
  // Үлдэгдлийг хүний хэлээр: сөрөг = жолооч платформд өртэй (шимтгэл), эерэг = платформ жолоочид өгөх ёстой
  const debt = d ? Math.max(0, -d.balance) : 0;
  const owed = d ? Math.max(0, d.balance) : 0;
  const limit = d ? Math.abs(d.creditLimit) : 0;
  const over = d ? d.balance < d.creditLimit : false;
  const room = d ? Math.max(0, d.balance - d.creditLimit) : 0;

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="toolbar">
          <strong style={{ fontSize: 18 }}>{d?.user.name ?? 'Жолоочийн дэвтэр'}</strong>
          {d && <span className="muted">{phone(d.user.phone)}</span>}
          <div className="spacer" />
          {d && <Link className="link" to={`/drivers?driver=${d.id}`}>Профайл →</Link>}
          <button className="sm" onClick={onClose}>Хаах</button>
        </div>

        <AsyncState loading={ledger.loading} error={ledger.error}>
          {ledger.data && d && (
            <>
              {/* ---- Тооцооны байдал: хэн хэнд хэдийг өгөх ёстой вэ, өрийн хязгаар */}
              <div className="panel">
                <div className="row" style={{ alignItems: 'flex-start', gap: 28, flexWrap: 'wrap' }}>
                  <div style={{ flex: '1 1 260px', minWidth: 0 }}>
                    <div className="field-label">Тооцооны байдал</div>
                    <div className={over ? 'neg' : debt > 0 ? 'warn-text' : owed > 0 ? 'pos' : ''} style={{ fontSize: 30, fontWeight: 800, lineHeight: 1.15 }}>
                      {mnt(debt || owed)}
                    </div>
                    <div style={{ fontWeight: 600, marginTop: 2 }}>
                      {debt > 0 ? 'Жолооч платформд төлөх шимтгэлийн өр' : owed > 0 ? 'Платформ жолоочид шилжүүлэх орлого' : 'Тооцоо тэнцсэн'}
                    </div>
                    <div className="meta" style={{ marginTop: 4 }}>
                      {debt > 0
                        ? 'Бэлэн мөнгөөр авсан аяллын шимтгэл хуримтлагдсан. Жолооч төлөхөд доор бүртгэнэ.'
                        : owed > 0
                          ? 'Цахимаар (QPay) төлөгдсөн аяллын орлого. Жолоочид шилжүүлээд доор бүртгэнэ.'
                          : 'Жолооч ба платформын хооронд төлөх зүйл алга.'}
                    </div>
                  </div>

                  <div style={{ flex: '1 1 260px', minWidth: 0 }}>
                    <div className="field-label">Өрийн дээд хязгаар</div>
                    {limitEdit === null ? (
                      <div className="row" style={{ gap: 10, alignItems: 'baseline' }}>
                        <span style={{ fontSize: 20, fontWeight: 700 }}>{mnt(limit)}</span>
                        <button className="sm" onClick={() => setLimitEdit(String(limit))}>Өөрчлөх</button>
                      </div>
                    ) : (
                      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                        <input type="number" value={limitEdit} onChange={(e) => setLimitEdit(e.target.value)} style={{ width: 130 }} step={10000} min={0} />
                        <span className="muted">₮</span>
                        <button className="primary sm" disabled={saving} onClick={() => void saveLimit()}>Хадгалах</button>
                        <button className="sm" onClick={() => setLimitEdit(null)}>Болих</button>
                      </div>
                    )}
                    {/* Өр хязгаарын хэдэн хувьд хүрснийг харуулна */}
                    <div style={{ height: 6, borderRadius: 3, background: 'var(--panel-2)', margin: '10px 0 6px', overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: `${limit > 0 ? Math.min(100, (debt / limit) * 100) : debt > 0 ? 100 : 0}%`, background: over ? 'var(--danger)' : 'var(--brand)' }} />
                    </div>
                    <div className={over ? 'neg' : 'meta'} style={{ fontSize: 12, fontWeight: over ? 600 : 400 }}>
                      {over
                        ? `Хязгаараас ${mnt(debt - limit)} хэтэрсэн — жолооч ээлж эхлүүлж чадахгүй`
                        : debt > 0
                          ? `Хязгаар хүртэл ${mnt(room)} үлдсэн. Хэтэрвэл ээлж эхлүүлж чадахгүй.`
                          : 'Шимтгэлийн өр энэ дүнгээс хэтэрвэл жолооч ээлж эхлүүлж чадахгүй.'}
                    </div>
                  </div>
                </div>

                {owed === 0 && (
                  <div className="meta" style={{ marginTop: 12 }}>
                    Банкны данс:{' '}
                    {d.bankAccount
                      ? <span style={{ color: 'var(--ink)' }}>{d.bankName} · {d.bankAccount}{d.bankAccountName ? ` · ${d.bankAccountName}` : ''}</span>
                      : 'бүртгээгүй'}
                  </div>
                )}
                {ledger.data.reconciliation.ok ? (
                  <div className="meta" style={{ marginTop: owed === 0 ? 6 : 12 }}>
                    <Badge status="APPROVED" label="Дэвтэр тулсан" /> үлдэгдэл гүйлгээний нийлбэртэй таарч байна
                  </div>
                ) : (
                  <div className="state error" style={{ padding: 12, marginTop: 12 }}>
                    ⚠️ Хадгалсан үлдэгдэл {mnt(ledger.data.reconciliation.cached)} ба гүйлгээний нийлбэр {mnt(ledger.data.reconciliation.ledgerSum)} зөрж байна. Заавал шалгана уу.
                  </div>
                )}
              </div>

              {error && <div className="state error" style={{ padding: 10, marginBottom: 14 }}>{error}</div>}

              {/* ---- Тооцоо хийх: үлдэгдлийн тэмдгээс хамаарч ганц л үйлдэл санал болгоно */}
              <div className="panel">
                <strong>{debt > 0 ? 'Өр төлөлт бүртгэх' : owed > 0 ? 'Олголт бүртгэх' : 'Тооцоо хийх'}</strong>
                <p className="muted" style={{ margin: '4px 0 10px' }}>
                  {debt > 0
                    ? 'Жолооч шимтгэлийн өрөө бэлнээр эсвэл шилжүүлгээр төлсөн бол дүнг нь бүртгэнэ — өр тэр хэмжээгээр багасна.'
                    : owed > 0
                      ? 'Жолоочийн дансанд орлогыг нь шилжүүлсний ДАРАА дүнг нь бүртгэнэ — үлдэгдэл тэр хэмжээгээр багасна.'
                      : 'Одоогоор төлөх, шилжүүлэх дүн алга.'}
                </p>
                {/* Олголтын үед хаашаа шилжүүлэхийг эндээс харна */}
                {owed > 0 && <BankBox driver={d} />}
                {(debt > 0 || owed > 0) && (
                  <div className="toolbar" style={{ marginBottom: 0, flexWrap: 'wrap' }}>
                    <input type="number" placeholder="Дүн (₮)" value={settleAmount} onChange={(e) => setSettleAmount(e.target.value)} style={{ width: 140 }} min={100} step={100} />
                    <button className="sm" title="Бүтэн дүнг бөглөх" onClick={() => setSettleAmount(String(debt || owed))}>Бүгд</button>
                    <input placeholder="Тайлбар (заавал биш)" value={settleNote} onChange={(e) => setSettleNote(e.target.value)} style={{ flex: 1, minWidth: 160 }} />
                    <button className="primary sm" disabled={saving} onClick={() => void settle(debt > 0 ? 'collect' : 'payout')}>
                      {saving ? 'Бүртгэж байна...' : debt > 0 ? 'Төлсөн гэж бүртгэх' : 'Шилжүүлсэн гэж бүртгэх'}
                    </button>
                  </div>
                )}
              </div>

              {/* ---- Гараар засвар: ховор, тиймээс хураалттай */}
              <div className="panel">
                <div className="row" style={{ cursor: 'pointer' }} onClick={() => setShowAdjust(!showAdjust)}>
                  <strong>Гараар засвар оруулах</strong>
                  <span className="muted">— буруу бичилт засах, нөхөн олговор, торгууль</span>
                  <div className="spacer" />
                  <button className="sm">{showAdjust ? 'Хураах' : 'Нээх'}</button>
                </div>
                {showAdjust && (
                  <>
                    <p className="muted" style={{ margin: '8px 0 10px' }}>
                      «Нэмэх» нь жолоочийн үлдэгдлийг өсгөнө (өрийг багасгана), «Хасах» нь бууруулна. Бүх засвар тайлбартайгаа дэвтэрт үлдэнэ, устгах боломжгүй.
                    </p>
                    <div className="toolbar" style={{ marginBottom: 0, flexWrap: 'wrap' }}>
                      <div className="tabs">
                        <button className={adjustSign === 1 ? 'active' : ''} onClick={() => setAdjustSign(1)}>+ Нэмэх</button>
                        <button className={adjustSign === -1 ? 'active' : ''} onClick={() => setAdjustSign(-1)}>− Хасах</button>
                      </div>
                      <input type="number" placeholder="Дүн (₮)" value={amount} onChange={(e) => setAmount(e.target.value)} style={{ width: 130 }} min={1} />
                      <input placeholder="Тайлбар (заавал)" value={note} onChange={(e) => setNote(e.target.value)} style={{ flex: 1, minWidth: 160 }} />
                      <button className="primary sm" disabled={saving} onClick={() => void adjust()}>
                        {saving ? 'Хадгалж байна...' : 'Засвар бичих'}
                      </button>
                    </div>
                  </>
                )}
              </div>

              <div className="field-label" style={{ margin: '4px 0 8px' }}>Гүйлгээний түүх</div>
              <table>
                <thead>
                  <tr>
                    <th>Огноо</th>
                    <th>Шалтгаан</th>
                    <th className="num">Дүн</th>
                    <th className="num">Үлдэгдэл</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.length === 0 && (
                    <tr><td colSpan={4} className="muted">Гүйлгээ бүртгэгдээгүй</td></tr>
                  )}
                  {entries.map((e) => (
                    <tr key={e.id}>
                      <td className="nowrap muted">{dt(e.createdAt)}</td>
                      <td>
                        {ledgerReasonLabel[e.reason] ?? e.reason}
                        {e.tripId && (
                          <> · <Link className="link" to={`/trips?trip=${e.tripId}`}>аялал →</Link></>
                        )}
                        {e.note && <div className="meta">{e.note}</div>}
                      </td>
                      <td className={`num ${e.amount > 0 ? 'pos' : 'neg'}`}>{signedMnt(e.amount)}</td>
                      <td className="num">{mnt(e.balanceAfter)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {nextCursor && (
                <div style={{ textAlign: 'center', marginTop: 12 }}>
                  <button className="sm" disabled={loadingMore} onClick={() => void loadMore()}>
                    {loadingMore ? 'Ачаалж байна...' : 'Өмнөх гүйлгээг харах'}
                  </button>
                </div>
              )}
            </>
          )}
        </AsyncState>
      </div>
    </div>
  );
}

/** Жолоочийн банкны данс — орлого шилжүүлэх газар. Дансны дугаарыг нэг товшилтоор хуулна. */
function BankBox({ driver: d }: { driver: DriverLedger['driver'] }) {
  const [copied, setCopied] = useState(false);
  if (!d.bankAccount) {
    return (
      <div className="bank-box missing">
        <strong>Банкны данс бүртгээгүй</strong>
        <div className="meta">
          Жолооч апп-ынхаа «Хэтэвч» хэсэгт дансаа оруулаагүй байна. Шилжүүлэхээс өмнө жолоочоос ({phone(d.user.phone)}) дансыг нь лавлана уу.
        </div>
      </div>
    );
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(d.bankAccount ?? '');
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* хуулах эрхгүй хөтөч — дугаар дэлгэц дээр харагдаж байгаа */ }
  };
  return (
    <div className="bank-box">
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="field-label" style={{ marginBottom: 2 }}>Шилжүүлэх данс</div>
        <div><span className="muted">{d.bankName}</span> · <strong className="bank-no">{d.bankAccount}</strong></div>
        <div className="meta">Эзэмшигч: {d.bankAccountName || '—'}</div>
      </div>
      <button className="sm" onClick={() => void copy()}>{copied ? 'Хуулагдлаа' : 'Дансыг хуулах'}</button>
    </div>
  );
}

/**
 * Жолоочдын орлого татах хүсэлтүүд. Оператор банкаар гараар шилжүүлээд
 * "Шилжүүлсэн" дарна — тэр үед л дэвтэрт PAYOUT бичигдэнэ. Үлдэгдэл хүрэхгүй
 * болсон бол сервер татгалзана (жолооч өртэй үлдэхгүй).
 */
function PayoutsSection({ onChanged, onOpenDriver }: { onChanged: () => void; onOpenDriver: (driverId: string) => void }) {
  const [status, setStatus] = useState<'PENDING' | 'PAID' | 'REJECTED'>('PENDING');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const list = useAsync(() => api.get<{ payouts: PayoutRequest[] }>('/admin/payouts', { status }), [status]);
  const rows = list.data?.payouts ?? [];

  const decide = async (p: PayoutRequest, action: 'pay' | 'reject') => {
    const who = p.driver?.user.name ?? p.driver?.user.phone ?? 'жолооч';
    const note = action === 'pay'
      ? window.prompt(`${who} — ${mnt(p.amount)} шилжүүлсэн үү?\n${p.bankName} ${p.bankAccount} (${p.accountName})\n\nГүйлгээний тэмдэглэл (заавал биш):`, '')
      : window.prompt(`${who} — ${mnt(p.amount)} хүсэлтийг татгалзах шалтгаан:`, '');
    if (note === null) return;
    setBusy(p.id); setError(null);
    try {
      await api.post(`/admin/payouts/${p.id}/${action}`, { note: note.trim() || undefined });
      await list.reload();
      onChanged();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Үйлдэл амжилтгүй');
    } finally {
      setBusy(null);
    }
  };

  return (
    <section style={{ marginTop: 28 }}>
      <div className="row" style={{ marginBottom: 10, flexWrap: 'wrap', rowGap: 8 }}>
        <strong style={{ fontSize: 15 }}>Орлого татах хүсэлт</strong>
        <span className="muted">— жолооч апп дээрээс орлогоо дансандаа татахыг хүссэн</span>
        <div className="spacer" />
        <div className="tabs">
          {([['PENDING', 'Хүлээгдэж буй'], ['PAID', 'Шилжүүлсэн'], ['REJECTED', 'Татгалзсан']] as const).map(([v, label]) => (
            <button key={v} className={status === v ? 'active' : ''} onClick={() => setStatus(v)}>
              {label}{v === 'PENDING' && status === 'PENDING' && rows.length > 0 ? ` · ${rows.length}` : ''}
            </button>
          ))}
        </div>
      </div>
      {error && <div className="state error">{error}</div>}
      <AsyncState loading={list.loading} error={list.error}>
        {rows.length === 0 ? (
          <div className="dash-empty" style={{ paddingTop: 4 }}>{status === 'PENDING' ? 'Хүлээгдэж буй хүсэлт алга' : 'Бичлэг алга'}</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Жолооч</th>
                  <th>Данс</th>
                  <th className="num">Дүн</th>
                  <th>Огноо</th>
                  {status !== 'PENDING' && <th>Тэмдэглэл</th>}
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div><strong>{p.driver?.user.name ?? 'Нэргүй'}</strong></div>
                      <div className="muted">{p.driver ? phone(p.driver.user.phone) : ''}</div>
                    </td>
                    <td>
                      <div>{p.bankName} · <strong>{p.bankAccount}</strong></div>
                      <div className="muted">{p.accountName}</div>
                    </td>
                    <td className="num"><strong>{mnt(p.amount)}</strong></td>
                    <td className="nowrap muted">
                      {dt(p.createdAt)}
                      {p.processedAt && <div className="meta">шийдсэн {dt(p.processedAt)}</div>}
                    </td>
                    {status !== 'PENDING' && <td className="muted">{p.note ?? ''}</td>}
                    <td className="nowrap">
                      {p.driver && <button className="sm" onClick={() => onOpenDriver(p.driver!.id)}>Тооцоо харах</button>}{' '}
                      {status === 'PENDING' && (
                        <>
                          <button className="sm primary" disabled={busy === p.id} onClick={() => void decide(p, 'pay')}>Шилжүүлсэн</button>{' '}
                          <button className="sm danger" disabled={busy === p.id} onClick={() => void decide(p, 'reject')}>Татгалзах</button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AsyncState>
    </section>
  );
}
