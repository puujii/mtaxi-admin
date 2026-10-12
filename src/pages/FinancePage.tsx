import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError, api } from '../api/client';
import { useAsync } from '../api/hooks';
import type { DriverLedger, LedgerEntry, Settlement } from '../api/types';
import { AsyncState, Badge } from '../components/ui';
import { dateInput, downloadCsv, dt, ledgerReasonLabel, mnt, phone, signedMnt } from '../components/format';

const daysAgo = (n: number) => new Date(Date.now() - n * 86400_000);
type Range = 'today' | 'week' | 'month' | '';
type SortKey = 'balance' | 'commission' | 'earning' | 'name';

export default function FinancePage() {
  const [params, setParams] = useSearchParams();
  const [from, setFrom] = useState(dateInput(daysAgo(7)));
  const [to, setTo] = useState(dateInput(new Date()));
  const [openDriver, setOpenDriver] = useState<string | null>(params.get('driver'));
  const [sort, setSort] = useState<SortKey>('balance');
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

  const rows = (report.data?.drivers ?? [])
    .filter((d) => !onlyBlocked || d.balance < d.creditLimit)
    .sort((a, b) => {
      if (sort === 'name') return (a.name ?? a.phone).localeCompare(b.name ?? b.phone);
      if (sort === 'commission') return a.commission - b.commission; // сөрөг тоо: их суутгасан нь эхэнд
      if (sort === 'earning') return b.earning - a.earning;
      return a.balance - b.balance;
    });

  const exportCsv = () => {
    downloadCsv(
      `moriflex-tootsoo-${from}-${to}.csv`,
      ['Жолооч', 'Утас', 'Шимтгэл', 'Орлого', 'Цэнэглэлт', 'Олголт', 'Үлдэгдэл', 'Хязгаар'],
      rows.map((d) => [d.name ?? '', d.phone, -d.commission, d.earning, d.topup, d.payout, d.balance, d.creditLimit]),
    );
  };

  const blockedCount = report.data?.drivers.filter((d) => d.balance < d.creditLimit).length ?? 0;

  return (
    <>
      <h1 className="page-title">Жолоочийн санхүү</h1>
      <p className="page-sub">Шимтгэлийн тооцоо, дансны үлдэгдэл, гараар засвар</p>

      <div className="toolbar">
        <div className="tabs">
          {([['today', 'Өнөөдөр'], ['week', '7 хоног'], ['month', '30 хоног']] as const).map(([v, label]) => (
            <button key={v} className={range === v ? 'active' : ''} onClick={() => applyRange(v)}>{label}</button>
          ))}
        </div>
        <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
        <span className="muted">—</span>
        <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        <div className="spacer" />
        <button className="sm" disabled={rows.length === 0} onClick={exportCsv}>CSV татах</button>
        <button className="sm" onClick={() => void report.reload()}>Шинэчлэх</button>
      </div>

      <AsyncState loading={report.loading} error={report.error}>
        {report.data && (
          <div className={report.refreshing ? 'dim' : ''}>
            <div className="cards" style={{ marginBottom: 20 }}>
              <div className="card">
                <div className="label">Нийт эргэлт</div>
                <div className="value">{mnt(report.data.totals.gross)}</div>
                <div className="meta">{report.data.totals.tripCount} дууссан аялал</div>
              </div>
              <div className="card">
                <div className="label">Шимтгэлийн орлого</div>
                <div className="value">{mnt(report.data.totals.commissionIncome)}</div>
                <div className="meta">
                  {report.data.totals.gross > 0
                    ? `эргэлтийн ${Math.round((report.data.totals.commissionIncome / report.data.totals.gross) * 100)}%`
                    : '—'}
                </div>
              </div>
              <div className="card">
                <div className="label">Жолоочид олгох</div>
                <div className="value">{mnt(report.data.totals.earning)}</div>
                <div className="meta">цахим төлбөрт аялалын цэвэр орлого</div>
              </div>
              <div className="card">
                <div className="label">Цэнэглэлт / олголт</div>
                <div className="value">{mnt(report.data.totals.topup)}</div>
                <div className="meta">олгосон {mnt(Math.abs(report.data.totals.payout))}</div>
              </div>
              <div className="card">
                <div className="label">Хязгаар хэтэрсэн</div>
                <div className={`value ${blockedCount > 0 ? 'neg' : ''}`}>{blockedCount}</div>
                <div className="meta">онлайн болох боломжгүй жолооч</div>
              </div>
            </div>

            <div className="toolbar">
              <span className="muted">Эрэмбэ:</span>
              <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
                <option value="balance">Үлдэгдэл (бага нь эхэнд)</option>
                <option value="commission">Шимтгэл (их нь эхэнд)</option>
                <option value="earning">Орлого (их нь эхэнд)</option>
                <option value="name">Нэр</option>
              </select>
              <label className="row muted" style={{ gap: 6, cursor: 'pointer' }}>
                <input type="checkbox" checked={onlyBlocked} onChange={(e) => setOnlyBlocked(e.target.checked)} />
                зөвхөн хязгаар хэтэрсэн
              </label>
              <div className="spacer" />
              <span className="muted">{rows.length} жолооч</span>
            </div>

            {rows.length === 0 ? (
              <div className="state">Энэ хугацаанд гүйлгээ бүртгэгдээгүй байна</div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Жолооч</th>
                      <th className="num">Шимтгэл</th>
                      <th className="num">Орлого</th>
                      <th className="num">Цэнэглэлт</th>
                      <th className="num">Олголт</th>
                      <th className="num">Үлдэгдэл</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((d) => {
                      const blocked = d.balance < d.creditLimit;
                      return (
                        <tr key={d.driverId} className="clickable" onClick={() => setOpenDriver(d.driverId)}>
                          <td>
                            <div><strong>{d.name ?? 'Нэргүй'}</strong></div>
                            <div className="muted">{phone(d.phone)}</div>
                          </td>
                          <td className="num">{mnt(-d.commission)}</td>
                          <td className="num">{mnt(d.earning)}</td>
                          <td className="num">{mnt(d.topup)}</td>
                          <td className="num">{mnt(Math.abs(d.payout))}</td>
                          <td className={`num ${blocked ? 'neg' : d.balance < 0 ? 'warn-text' : 'pos'}`}>
                            {mnt(d.balance)}
                            {blocked && <div className="meta">хязгаар {mnt(d.creditLimit)}</div>}
                          </td>
                          <td className="nowrap">
                            <button className="sm" onClick={(e) => { e.stopPropagation(); setOpenDriver(d.driverId); }}>Дэвтэр</button>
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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Дахин ачаалахад нэмж татсан хуудсуудаа хаяна
  useEffect(() => { setMore([]); setCursor(undefined); }, [ledger.data]);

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
    const value = Number(amount);
    if (!Number.isInteger(value) || value === 0) {
      setError('Дүн тэгээс ялгаатай бүхэл тоо байна');
      return;
    }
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

  /** Олголт / бэлнээр авсан — дүнг асууж дэвтэрт бичнэ */
  const settle = async (kind: 'payout' | 'collect') => {
    const d = ledger.data?.driver;
    if (!d) return;
    const suggested = kind === 'payout' ? d.balance : -d.balance;
    const raw = window.prompt(kind === 'payout' ? 'Жолоочид шилжүүлсэн дүн (₮):' : 'Жолоочоос бэлнээр авсан дүн (₮):', String(Math.max(0, suggested)));
    if (raw == null) return;
    const amount = Number(raw);
    if (!Number.isInteger(amount) || amount <= 0) { setError('Дүн эерэг бүхэл тоо байна'); return; }
    setSaving(true); setError(null);
    try {
      await api.post(`/admin/drivers/${driverId}/${kind}`, { amount });
      await ledger.reload();
      onChanged();
    } catch (e) { setError(e instanceof ApiError ? e.message : 'Бүртгэж чадсангүй'); } finally { setSaving(false); }
  };

  const saveLimit = async () => {
    const value = Number(limitEdit);
    if (!Number.isInteger(value) || value > 0) {
      setError('Хязгаар тэг эсвэл сөрөг бүхэл тоо байна (ж: -50000)');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api.patch(`/admin/drivers/${driverId}/credit-limit`, { creditLimit: value });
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
              <div className="mini-cards">
                <div className="card">
                  <div className="label">Үлдэгдэл</div>
                  <div className={`value ${d.balance < d.creditLimit ? 'neg' : d.balance < 0 ? 'warn-text' : 'pos'}`}>{mnt(d.balance)}</div>
                  {d.balance < d.creditLimit && <div className="meta">хязгаар хэтэрсэн — онлайн болохгүй</div>}
                </div>
                <div className="card">
                  <div className="label">Зээлийн хязгаар</div>
                  {limitEdit === null ? (
                    <>
                      <div className="value">{mnt(d.creditLimit)}</div>
                      <button className="sm" style={{ marginTop: 6 }} onClick={() => setLimitEdit(String(d.creditLimit))}>Өөрчлөх</button>
                    </>
                  ) : (
                    <div className="row" style={{ marginTop: 6 }}>
                      <input type="number" value={limitEdit} onChange={(e) => setLimitEdit(e.target.value)} style={{ width: 120 }} step={10000} max={0} />
                      <button className="primary sm" disabled={saving} onClick={() => void saveLimit()}>Хадгалах</button>
                      <button className="sm" onClick={() => setLimitEdit(null)}>Болих</button>
                    </div>
                  )}
                </div>
                <div className="card">
                  <div className="label">Тулгалт</div>
                  <div className="value">
                    {ledger.data.reconciliation.ok ? <Badge status="APPROVED" label="Зөв" /> : <Badge status="REJECTED" label="Зөрүүтэй" />}
                  </div>
                  <div className="meta">дэвтэр {mnt(ledger.data.reconciliation.ledgerSum)}</div>
                </div>
              </div>

              {!ledger.data.reconciliation.ok && (
                <div className="state error" style={{ padding: 12, marginBottom: 16 }}>
                  ⚠️ Кэш {mnt(ledger.data.reconciliation.cached)} ба дэвтрийн нийлбэр {mnt(ledger.data.reconciliation.ledgerSum)} зөрж байна. Заавал шалгана уу.
                </div>
              )}

              <div className="panel">
                <strong>Тооцоо хийх</strong>
                <p className="muted" style={{ margin: '4px 0 10px' }}>
                  <b>Олголт</b> — платформ жолоочид цахим орлогыг нь шилжүүлсэн (үлдэгдэл буурна). <b>Бэлнээр авсан</b> — жолооч шимтгэлийн өрөө бэлнээр төлсөн (үлдэгдэл нэмэгдэнэ).
                </p>
                <div className="row">
                  <button className="sm" disabled={saving || d.balance <= 0} onClick={() => void settle('payout')}>Олголт бүртгэх{d.balance > 0 ? ` (${mnt(d.balance)})` : ''}</button>
                  <button className="sm" disabled={saving || d.balance >= 0} onClick={() => void settle('collect')}>Бэлнээр авсан{d.balance < 0 ? ` (${mnt(-d.balance)})` : ''}</button>
                </div>
              </div>

              <div className="panel">
                <strong>Гараар засвар оруулах</strong>
                <p className="muted" style={{ margin: '4px 0 10px' }}>
                  Эерэг дүн жолоочид нэмнэ (ж: бэлэн цэнэглэлт), сөрөг дүн хасна. Бүх засвар дэвтэрт үлдэнэ.
                </p>
                <div className="toolbar" style={{ marginBottom: 8 }}>
                  <input
                    type="number"
                    placeholder="Дүн (₮)"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    style={{ width: 140 }}
                  />
                  <input
                    placeholder="Тайлбар (заавал)"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    style={{ flex: 1 }}
                  />
                  <button className="primary sm" disabled={saving} onClick={() => void adjust()}>
                    {saving ? 'Хадгалж байна...' : 'Хадгалах'}
                  </button>
                </div>
                {error && <div className="state error" style={{ padding: 8 }}>{error}</div>}
              </div>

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
