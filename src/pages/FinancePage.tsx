import { useState } from 'react';
import { api } from '../api/client';
import { useAsync } from '../api/hooks';
import type { DriverLedger, Settlement } from '../api/types';
import { AsyncState } from '../components/ui';
import { dateInput, dt, ledgerReasonLabel, mnt, phone, signedMnt } from '../components/format';

const daysAgo = (n: number) => new Date(Date.now() - n * 86400_000);

export default function FinancePage() {
  const [from, setFrom] = useState(dateInput(daysAgo(7)));
  const [to, setTo] = useState(dateInput(new Date()));
  const [openDriver, setOpenDriver] = useState<string | null>(null);

  const report = useAsync(
    () => api.get<Settlement>('/admin/settlement', { from, to }),
    [from, to],
  );

  return (
    <>
      <h1 className="page-title">Жолоочийн санхүү</h1>
      <p className="page-sub">Комиссын тооцоо, дансны үлдэгдэл, гараар засвар</p>

      <div className="toolbar">
        <label className="muted">Эхлэх</label>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <label className="muted">Дуусах</label>
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        <div className="spacer" />
        <button className="sm" onClick={() => void report.reload()}>Шинэчлэх</button>
      </div>

      <AsyncState
        loading={report.loading}
        error={report.error}
        empty={report.data?.drivers.length === 0}
        emptyText="Энэ хугацаанд гүйлгээ бүртгэгдээгүй байна"
      >
        {report.data && (
          <>
            <div className="cards">
              <div className="card">
                <div className="label">Нийт эргэлт</div>
                <div className="value">{mnt(report.data.totals.gross)}</div>
                <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>
                  {report.data.totals.tripCount} аялал
                </div>
              </div>
              <div className="card">
                <div className="label">Шимтгэлийн орлого</div>
                <div className="value">{mnt(report.data.totals.commissionIncome)}</div>
              </div>
              <div className="card">
                <div className="label">Жолоочид олгох</div>
                <div className="value">{mnt(report.data.totals.earning)}</div>
              </div>
              <div className="card">
                <div className="label">Цэнэглэлт</div>
                <div className="value">{mnt(report.data.totals.topup)}</div>
              </div>
            </div>

            <table>
              <thead>
                <tr>
                  <th>Жолооч</th>
                  <th className="num">Комисс</th>
                  <th className="num">Орлого</th>
                  <th className="num">Цэнэглэлт</th>
                  <th className="num">Үлдэгдэл</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {report.data.drivers.map((d) => {
                  const blocked = d.balance < d.creditLimit;
                  return (
                    <tr key={d.driverId}>
                      <td>{phone(d.phone)}</td>
                      <td className="num">{mnt(-d.commission)}</td>
                      <td className="num">{mnt(d.earning)}</td>
                      <td className="num">{mnt(d.topup)}</td>
                      <td className="num" style={{ color: blocked ? '#c0392b' : undefined, fontWeight: 600 }}>
                        {mnt(d.balance)}
                        {blocked && <div className="muted" style={{ fontSize: 11 }}>хязгаар хэтэрсэн</div>}
                      </td>
                      <td>
                        <button className="sm" onClick={() => setOpenDriver(d.driverId)}>Дэвтэр</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </>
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

/** Нэг жолоочийн дэвтрийн түүх ба гараар засвар */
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
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

    setSaving(true);
    setError(null);
    try {
      await api.post(`/admin/drivers/${driverId}/ledger/adjust`, { amount: value, note: note.trim() });
      setAmount('');
      setNote('');
      await ledger.reload();
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Засвар хийж чадсангүй');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="toolbar">
          <strong>Жолоочийн дэвтэр</strong>
          <div className="spacer" />
          <button className="sm" onClick={onClose}>Хаах</button>
        </div>

        <AsyncState loading={ledger.loading} error={ledger.error}>
          {ledger.data && (
            <>
              <div className="cards">
                <div className="card">
                  <div className="label">{phone(ledger.data.driver.user.phone)}</div>
                  <div className="value">{mnt(ledger.data.driver.balance)}</div>
                </div>
                <div className="card">
                  <div className="label">Зээлийн хязгаар</div>
                  <div className="value">{mnt(ledger.data.driver.creditLimit)}</div>
                </div>
              </div>

              {!ledger.data.reconciliation.ok && (
                <div className="state error" style={{ marginBottom: 16 }}>
                  ⚠️ Тулгалт зөрж байна — кэш {mnt(ledger.data.reconciliation.cached)},
                  дэвтэр {mnt(ledger.data.reconciliation.ledgerSum)}. Заавал шалгана уу.
                </div>
              )}

              <div className="panel">
                <strong>Гараар засвар оруулах</strong>
                <p className="muted" style={{ margin: '4px 0 10px' }}>
                  Эерэг дүн жолоочид нэмнэ, сөрөг дүн хасна. Бүх засвар дэвтэрт үлдэнэ.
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
                  <button className="sm" disabled={saving} onClick={() => void adjust()}>
                    {saving ? 'Хадгалж байна...' : 'Хадгалах'}
                  </button>
                </div>
                {error && <div className="state error">{error}</div>}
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
                  {ledger.data.entries.map((e) => (
                    <tr key={e.id}>
                      <td>{dt(e.createdAt)}</td>
                      <td>
                        {ledgerReasonLabel[e.reason] ?? e.reason}
                        {e.note && <div className="muted" style={{ fontSize: 11 }}>{e.note}</div>}
                      </td>
                      <td className="num" style={{ color: e.amount > 0 ? '#1e8449' : '#c0392b', fontWeight: 600 }}>
                        {signedMnt(e.amount)}
                      </td>
                      <td className="num">{mnt(e.balanceAfter)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </AsyncState>
      </div>
    </div>
  );
}
