import { Fragment, useEffect, useState } from 'react';
import { ApiError, api } from '../api/client';
import { useAsync } from '../api/hooks';
import type { TripDetail } from '../api/types';
import { AsyncState, Badge } from './ui';
import {
  between, cancelledByLabel, dt, dur, km, mnt, paymentMethodLabel, paymentStatusLabel,
  phone, preferenceLabel, tripStatusLabel, vehicleClassLabel,
} from './format';

/** Аялалын дэлгэрэнгүй — жагсаалтын мөр дээр дарахад баруун талд нээгдэнэ */
export default function TripDrawer({ tripId, onClose }: { tripId: string; onClose: () => void }) {
  const trip = useAsync(() => api.get<TripDetail>(`/admin/trips/${tripId}`), [tripId]);

  // Escape дарахад хаагдана
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const t = trip.data;
  const [fineBusy, setFineBusy] = useState(false);

  /** Цуцлалтын торгууль: жолоочоос дэвтрээр, зорчигчоос дараагийн аялалаар */
  const fine = async (target: 'PASSENGER' | 'DRIVER') => {
    const raw = window.prompt(`${target === 'DRIVER' ? 'Жолоочоос суутгах' : 'Зорчигчийн өрөнд нэмэх'} торгуулийн дүн (₮):`, '1000');
    if (raw == null) return;
    const amount = Number(raw);
    if (!Number.isInteger(amount) || amount <= 0) { alert('Дүн эерэг бүхэл тоо байна'); return; }
    const note = window.prompt('Шалтгаан (заавал):', 'Үндэслэлгүй цуцлалт');
    if (!note || note.trim().length < 2) return;
    setFineBusy(true);
    try {
      await api.post(`/admin/trips/${tripId}/fine`, { target, amount, note: note.trim() });
      alert('Торгууль бүртгэгдлээ');
      await trip.reload();
    } catch (e) { alert(e instanceof ApiError ? e.message : 'Бүртгэж чадсангүй'); } finally { setFineBusy(false); }
  };

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="toolbar">
          <strong style={{ fontSize: 18 }}>{t?.code ?? 'Аялал'}</strong>
          {t && <Badge status={t.status} label={tripStatusLabel[t.status]} />}
          <div className="spacer" />
          <button className="sm" onClick={() => void trip.reload()}>Шинэчлэх</button>
          <button className="sm" onClick={onClose}>Хаах</button>
        </div>

        <AsyncState loading={trip.loading} error={trip.error}>
          {t && (
            <>
              {/* Оролцогчид */}
              <div className="kv-grid">
                <div className="panel">
                  <div className="field-label">Зорчигч</div>
                  <div><strong>{t.passenger?.name ?? 'Нэргүй'}</strong></div>
                  <div className="muted">
                    {t.passenger ? phone(t.passenger.phone) : '-'} · ⭐ {t.passenger?.rating.toFixed(1) ?? '-'}
                  </div>
                  <div className="muted" style={{ marginTop: 6 }}>
                    {t.passengerCount} зорчигч
                    {t.femaleDriverOnly && ' · зөвхөн эмэгтэй жолооч'}
                  </div>
                  {t.preferences.length > 0 && (
                    <div className="chips">
                      {t.preferences.map((p) => <span key={p} className="chip">{preferenceLabel[p] ?? p}</span>)}
                    </div>
                  )}
                  {t.note && <div className="muted" style={{ marginTop: 6 }}>Тэмдэглэл: {t.note}</div>}
                </div>

                <div className="panel">
                  <div className="field-label">Жолооч</div>
                  {t.driver ? (
                    <>
                      <div><strong>{t.driver.user.name ?? 'Нэргүй'}</strong></div>
                      <div className="muted">{phone(t.driver.user.phone)} · ⭐ {t.driver.user.rating.toFixed(1)}</div>
                      {t.vehicle && (
                        <div className="muted" style={{ marginTop: 6 }}>
                          {t.vehicle.make} {t.vehicle.model} · {t.vehicle.color}
                          <br />
                          <strong>{t.vehicle.plateNumber}</strong> · {vehicleClassLabel[t.vehicle.vehicleClass] ?? t.vehicle.vehicleClass}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="muted">Жолооч томилогдоогүй</div>
                  )}
                </div>
              </div>

              {/* Чиглэл */}
              <div className="panel">
                <div className="field-label">Чиглэл · {vehicleClassLabel[t.vehicleClass] ?? t.vehicleClass}</div>
                <div className="route">
                  <div className="route-dot green" />
                  <div>
                    <div>{t.pickupAddress}</div>
                    <div className="muted">{t.pickupLat.toFixed(5)}, {t.pickupLng.toFixed(5)}</div>
                  </div>
                  {(t.stops ?? []).map((s, i) => (
                    <Fragment key={i}>
                      <div className="route-dot" style={{ background: 'var(--warning)' }} />
                      <div><div>Зогсолт {i + 1}: {s.address}</div><div className="muted">{s.lat.toFixed(5)}, {s.lng.toFixed(5)}</div></div>
                    </Fragment>
                  ))}
                  <div className="route-dot red" />
                  <div>
                    <div>{t.dropoffAddress}</div>
                    <div className="muted">{t.dropoffLat.toFixed(5)}, {t.dropoffLng.toFixed(5)}</div>
                  </div>
                </div>
                <div className="row" style={{ marginTop: 10 }}>
                  <a
                    className="link"
                    target="_blank"
                    rel="noreferrer"
                    href={`https://www.google.com/maps/dir/?api=1&origin=${t.pickupLat},${t.pickupLng}&destination=${t.dropoffLat},${t.dropoffLng}`}
                  >
                    Газрын зураг дээр харах ↗
                  </a>
                  <span className="muted">· замын цэг {t.track.length}</span>
                </div>
              </div>

              {/* Дүн ба төлбөр */}
              <div className="kv-grid">
                <div className="panel">
                  <div className="field-label">Дүн</div>
                  <table className="kv">
                    <tbody>
                      <tr><td>Урьдчилсан зай / хугацаа</td><td className="num">{km(t.estimatedDistanceM)} · {dur(t.estimatedDurationS)}</td></tr>
                      <tr><td>Бодит зай / хугацаа</td><td className="num">{km(t.actualDistanceM)} · {dur(t.actualDurationS)}</td></tr>
                      <tr><td>Урьдчилсан дүн</td><td className="num">{mnt(t.estimatedFare)}</td></tr>
                      {t.surgeMultiplier !== 1 && (
                        <tr><td>Эрэлтийн коэффициент</td><td className="num">×{t.surgeMultiplier}</td></tr>
                      )}
                      {t.discount > 0 && (
                        <tr><td>Урамшууллын хөнгөлөлт</td><td className="num">−{mnt(t.discount)}</td></tr>
                      )}
                      {t.waitingFee > 0 && <tr><td>Хүлээлгийн төлбөр</td><td className="num">+{mnt(t.waitingFee)}</td></tr>}
                      {(t.systemFee ?? 0) > 0 && <tr><td>Гуравдагч системийн төлбөр</td><td className="num">+{mnt(t.systemFee ?? 0)}</td></tr>}
                      {t.carriedFee > 0 && <tr><td>Өмнөх цуцлалтын хураамж</td><td className="num">+{mnt(t.carriedFee)}</td></tr>}
                      {t.cancellationFee > 0 && <tr><td>Цуцлалтын хураамж</td><td className="num">{mnt(t.cancellationFee)}</td></tr>}
                      {t.tip > 0 && <tr><td>Гарын мөнгө</td><td className="num pos">+{mnt(t.tip)}</td></tr>}
                      <tr><td><strong>Эцсийн дүн</strong></td><td className="num"><strong>{mnt(t.finalFare)}</strong></td></tr>
                    </tbody>
                  </table>
                </div>

                <div className="panel">
                  <div className="field-label">Төлбөр</div>
                  {t.payment ? (
                    <table className="kv">
                      <tbody>
                        <tr><td>Төрөл</td><td className="num">{paymentMethodLabel[t.payment.method] ?? t.payment.method}</td></tr>
                        <tr><td>Төлөв</td><td className="num"><Badge status={t.payment.status} label={paymentStatusLabel[t.payment.status]} /></td></tr>
                        <tr><td>Дүн</td><td className="num">{mnt(t.payment.amount)}</td></tr>
                        {t.payment.paidAt && <tr><td>Төлсөн</td><td className="num">{dt(t.payment.paidAt)}</td></tr>}
                        {t.payment.externalId && (
                          <tr><td>Гүйлгээний дугаар</td><td className="num muted">{t.payment.externalId}</td></tr>
                        )}
                      </tbody>
                    </table>
                  ) : (
                    <div className="muted">
                      Захиалгын сонголт: {paymentMethodLabel[t.paymentMethod] ?? t.paymentMethod}
                      <br />
                      Төлбөр үүсээгүй
                    </div>
                  )}
                </div>
              </div>

              {/* Хугацааны дараалал */}
              <div className="panel">
                <div className="field-label">Явц</div>
                <Timeline t={t} />
                {t.cancelledBy && (
                  <div className="muted" style={{ marginTop: 8 }}>
                    {cancelledByLabel[t.cancelledBy] ?? t.cancelledBy}
                    {t.cancelReason && ` — ${t.cancelReason}`}
                  </div>
                )}
                {t.status === 'CANCELLED' && (
                  <div className="row" style={{ marginTop: 10 }}>
                    <span className="muted">Торгууль:</span>
                    <button className="sm" disabled={fineBusy} onClick={() => void fine('PASSENGER')}>Зорчигчид</button>
                    {t.driver && <button className="sm" disabled={fineBusy} onClick={() => void fine('DRIVER')}>Жолоочид</button>}
                  </div>
                )}
              </div>

              {/* Саналууд */}
              <div className="panel">
                <div className="field-label">Илгээсэн саналууд · {t.offers.length}</div>
                {t.offers.length === 0 ? (
                  <div className="muted">Ойролцоо тохирох жолооч олдоогүй — санал илгээгдээгүй</div>
                ) : (
                  <table>
                    <thead>
                      <tr><th>Жолооч</th><th>Зай</th><th>Илгээсэн</th><th>Хариу</th></tr>
                    </thead>
                    <tbody>
                      {t.offers.map((o) => (
                        <tr key={o.id}>
                          <td>
                            {o.driver.user.name ?? 'Нэргүй'}
                            <div className="muted">{phone(o.driver.user.phone)}</div>
                          </td>
                          <td className="nowrap">{km(o.distanceM)}</td>
                          <td className="nowrap muted">{dt(o.sentAt)}</td>
                          <td>
                            {o.accepted === true && <Badge status="COMPLETED" label="Зөвшөөрсөн" />}
                            {o.accepted === false && <Badge status="CANCELLED" label="Татгалзсан" />}
                            {o.accepted == null && <Badge status="NONE" label="Хариу өгөөгүй" />}
                            {o.respondedAt && (
                              <div className="muted">{between(o.sentAt, o.respondedAt)} сек</div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          )}
        </AsyncState>
      </div>
    </div>
  );
}

/** Захиалснаас дуусах хүртэлх алхам бүр, хоорондын хугацааны хамт */
function Timeline({ t }: { t: TripDetail }) {
  const steps: { label: string; at: string | null }[] = [
    { label: 'Захиалсан', at: t.requestedAt },
    { label: 'Жолооч хүлээж авсан', at: t.acceptedAt },
    { label: 'Жолооч ирсэн', at: t.arrivedAt },
    { label: 'Аялал эхэлсэн', at: t.startedAt },
    t.cancelledAt
      ? { label: 'Цуцлагдсан', at: t.cancelledAt }
      : { label: 'Дууссан', at: t.completedAt },
  ];

  let prev: string | null = null;
  return (
    <ol className="timeline">
      {steps.map((s) => {
        const gap = between(prev, s.at);
        if (s.at) prev = s.at;
        return (
          <li key={s.label} className={s.at ? 'done' : ''}>
            <span>{s.label}</span>
            <span className="muted nowrap">
              {s.at ? dt(s.at) : '—'}
              {gap != null && gap > 0 && ` (+${dur(gap)})`}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
