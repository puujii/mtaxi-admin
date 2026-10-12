import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, api } from '../api/client';
import { useAsync } from '../api/hooks';
import type { DriverDetail, DriverStatus } from '../api/types';
import { AsyncState, Badge } from './ui';
import {
  documentStatusLabel, documentTypeLabel, driverStatusLabel, dt, genderLabel, mnt, phone,
  ratingTagLabel, tierLabel, tripStatusLabel, vehicleClassLabel,
} from './format';
import type { Feedback } from '../api/types';

const REQUIRED_DOCS = ['DRIVER_LICENSE', 'VEHICLE_CERTIFICATE', 'INSURANCE', 'VEHICLE_PHOTO'] as const;

/** Жолоочийн бүрэн мэдээлэл — жагсаалтын мөр дээр дарахад нээгдэнэ */
export default function DriverDrawer({
  driverId,
  onClose,
  onChanged,
}: {
  driverId: string;
  onClose: () => void;
  onChanged?: () => void;
}) {
  const driver = useAsync(() => api.get<DriverDetail>(`/admin/drivers/${driverId}`), [driverId]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [commissionEdit, setCommissionEdit] = useState<string | null>(null);
  const [showFeedback, setShowFeedback] = useState(false);
  const feedback = useAsync(() => showFeedback ? api.get<{ items: Feedback[] }>(`/admin/drivers/${driverId}/feedback`) : Promise.resolve({ items: [] as Feedback[] }), [driverId, showFeedback]);

  const saveCommission = async () => {
    const v = commissionEdit === '' ? null : Number(commissionEdit);
    if (v !== null && (!Number.isInteger(v) || v < 0 || v > 50)) { setError('Хувь 0–50 бүхэл тоо байна'); return; }
    setSaving(true); setError(null);
    try {
      await api.patch(`/admin/drivers/${driverId}/commission`, { commissionPercent: v });
      setCommissionEdit(null);
      await driver.reload();
      onChanged?.();
    } catch (e) { setError(e instanceof ApiError ? e.message : 'Хадгалж чадсангүй'); } finally { setSaving(false); }
  };

  const remove = async () => {
    if (!window.confirm('Жолоочийн бүртгэлийг устгах уу? Түдгэлзүүлж, нэвтрэх боломжгүй болгоно; аялалын түүх хадгалагдана.')) return;
    setSaving(true);
    try {
      await api.delete(`/admin/drivers/${driverId}`);
      onChanged?.();
      onClose();
    } catch (e) { setError(e instanceof ApiError ? e.message : 'Устгаж чадсангүй'); } finally { setSaving(false); }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const d = driver.data;

  const setStatus = async (next: DriverStatus) => {
    const msg: Record<DriverStatus, string> = {
      APPROVED: 'Жолоочийг баталгаажуулах уу? Онлайн болж дуудлага авах боломжтой болно.',
      REJECTED: 'Бүртгэлийг татгалзах уу?',
      SUSPENDED: 'Жолоочийг түдгэлзүүлэх үү? Онлайн байвал шууд офлайн болно.',
      PENDING: 'Дахин хянагдах төлөвт шилжүүлэх үү?',
    };
    if (!window.confirm(msg[next])) return;
    setSaving(true);
    setError(null);
    try {
      await api.patch(`/admin/drivers/${driverId}/status`, { status: next });
      await driver.reload();
      onChanged?.();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Хадгалж чадсангүй');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="toolbar">
          <strong style={{ fontSize: 18 }}>{d?.user.name ?? (d ? 'Нэргүй жолооч' : 'Жолооч')}</strong>
          {d && <Badge status={d.status} label={driverStatusLabel[d.status]} />}
          {d?.tier && <Badge status={d.tier === 'DIAMOND' ? 'APPROVED' : d.tier === 'PLATINUM' ? 'PENDING' : 'NONE'} label={tierLabel[d.tier]} />}
          {d && d.availability !== 'OFFLINE' && (
            <Badge status={d.availability} label={d.availability === 'ON_TRIP' ? 'Аялалд' : 'Онлайн'} />
          )}
          <div className="spacer" />
          <button className="sm" onClick={() => void driver.reload()}>Шинэчлэх</button>
          <button className="sm" onClick={onClose}>Хаах</button>
        </div>

        <AsyncState loading={driver.loading} error={driver.error}>
          {d && (
            <>
              {/* Үйлдэл */}
              <div className="row" style={{ marginBottom: 16, flexWrap: 'wrap' }}>
                {d.status !== 'APPROVED' && (
                  <button className="primary sm" disabled={saving} onClick={() => void setStatus('APPROVED')}>Батлах</button>
                )}
                {d.status === 'PENDING' && (
                  <button className="danger sm" disabled={saving} onClick={() => void setStatus('REJECTED')}>Татгалзах</button>
                )}
                {d.status === 'APPROVED' && (
                  <button className="danger sm" disabled={saving} onClick={() => void setStatus('SUSPENDED')}>Түдгэлзүүлэх</button>
                )}
                <Link className="link" to={`/finance?driver=${d.id}`} style={{ marginLeft: 6 }}>Дэвтэр харах →</Link>
                <Link className="link" to={`/trips?q=${d.user.phone}`}>Бүх аялал →</Link>
                <button className="sm" onClick={() => setShowFeedback((v) => !v)}>{showFeedback ? 'Үнэлгээ нуух' : 'Үнэлгээ'}</button>
                <div className="spacer" />
                <button className="danger sm" disabled={saving} onClick={() => void remove()}>Устгах</button>
              </div>

              {showFeedback && (
                <div className="panel">
                  <div className="field-label">Зорчигчоос ирсэн үнэлгээ</div>
                  <AsyncState loading={feedback.loading} error={feedback.error} empty={feedback.data?.items.length === 0} emptyText="Үнэлгээ ирээгүй">
                    <table>
                      <tbody>
                        {feedback.data?.items.map((f) => (
                          <tr key={f.id}>
                            <td className="nowrap muted">{dt(f.createdAt)}<div className="meta">{f.trip.code}</div></td>
                            <td className={`nowrap ${f.score < 4 ? 'neg' : 'pos'}`}>{'★'.repeat(f.score)}</td>
                            <td>{f.comment ?? <span className="muted">—</span>}{f.tags.length > 0 && <div className="meta">{f.tags.map((t) => ratingTagLabel[t] ?? t).join(', ')}</div>}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </AsyncState>
                </div>
              )}
              {error && <div className="state error" style={{ padding: 8 }}>{error}</div>}

              <div className="mini-cards">
                <div className="card"><div className="label">Дууссан аялал</div><div className="value">{d.tripCounts.completed}</div></div>
                <div className="card"><div className="label">Цуцалсан</div><div className="value">{d.tripCounts.cancelled}</div></div>
                <div className="card">
                  <div className="label">Үнэлгээ</div>
                  <div className="value">⭐ {d.user.rating.toFixed(1)} <span className="meta">({d.user.ratingCount ?? 0})</span></div>
                </div>
                <div className="card">
                  <div className="label">Үлдэгдэл</div>
                  <div className={`value ${d.balance < d.creditLimit ? 'neg' : ''}`}>{mnt(d.balance)}</div>
                  <div className="meta">хязгаар {mnt(d.creditLimit)}</div>
                </div>
                <div className="card">
                  <div className="label">Шимтгэлийн хувь</div>
                  {commissionEdit === null ? (
                    <>
                      <div className="value">{d.commissionPercent != null ? `${d.commissionPercent}%` : <span className="muted" style={{ fontSize: 14 }}>зэрэглэл/тариф</span>}</div>
                      <button className="sm" style={{ marginTop: 4 }} onClick={() => setCommissionEdit(d.commissionPercent != null ? String(d.commissionPercent) : '')}>Өөрчлөх</button>
                    </>
                  ) : (
                    <div className="row" style={{ marginTop: 4 }}>
                      <input type="number" min={0} max={50} value={commissionEdit} onChange={(e) => setCommissionEdit(e.target.value)} style={{ width: 70 }} placeholder="—" />
                      <button className="primary sm" disabled={saving} onClick={() => void saveCommission()}>OK</button>
                      <button className="sm" onClick={() => setCommissionEdit(null)}>✕</button>
                    </div>
                  )}
                </div>
              </div>

              <div className="kv-grid">
                <div className="panel">
                  <div className="field-label">Профайл</div>
                  <table className="kv"><tbody>
                    <tr><td>Утас</td><td className="num">{phone(d.user.phone)}</td></tr>
                    <tr><td>Хүйс</td><td className="num">{d.user.gender ? genderLabel[d.user.gender] : '—'}</td></tr>
                    <tr><td>Регистр</td><td className="num">{d.registerNumber ?? '—'}</td></tr>
                    <tr><td>Үнэмлэх</td><td className="num">{d.licenseNumber}</td></tr>
                    <tr><td>Үнэмлэх хүчинтэй</td><td className="num">{d.licenseExpiry ? dt(d.licenseExpiry).slice(0, 10) : '—'}</td></tr>
                    <tr><td>Бүртгүүлсэн</td><td className="num">{dt(d.createdAt)}</td></tr>
                    <tr><td>Сүүлд идэвхтэй</td><td className="num">{dt(d.lastSeenAt)}</td></tr>
                    <tr><td>Хэрэглэгчийн эрх</td><td className="num">{d.user.isActive === false ? <span className="neg">Хаагдсан</span> : 'Идэвхтэй'}</td></tr>
                  </tbody></table>
                </div>

                <div className="panel">
                  <div className="field-label">Машин · {d.vehicles.length}</div>
                  {d.vehicles.length === 0 && <div className="muted">Машин бүртгээгүй</div>}
                  {d.vehicles.map((v) => (
                    <div key={v.id} style={{ marginBottom: 10 }}>
                      <div><strong>{v.plateNumber}</strong> · {vehicleClassLabel[v.vehicleClass] ?? v.vehicleClass}</div>
                      <div className="muted">{v.make} {v.model} · {v.year} · {v.color}{v.seats ? ` · ${v.seats} суудал` : ''}</div>
                    </div>
                  ))}

                  <div className="field-label" style={{ marginTop: 12 }}>Гэрээ</div>
                  {d.agreementVersion == null ? (
                    <div className="muted">Идэвхтэй гэрээ нийтлэгдээгүй</div>
                  ) : d.agreements?.[0]?.version === d.agreementVersion ? (
                    <div>
                      <Badge status="APPROVED" label={`v${d.agreementVersion} зөвшөөрсөн`} />
                      <div className="meta" style={{ marginTop: 4 }}>
                        {dt(d.agreements[0].acceptedAt)} · {d.agreements[0].phone ? phone(d.agreements[0].phone) : ''}{d.agreements[0].ip ? ` · ${d.agreements[0].ip}` : ''}
                      </div>
                    </div>
                  ) : (
                    <div>
                      <Badge status="PENDING" label={`v${d.agreementVersion} зөвшөөрөөгүй`} />
                      {d.agreements?.[0] && <div className="meta" style={{ marginTop: 4 }}>сүүлд v{d.agreements[0].version} · {dt(d.agreements[0].acceptedAt)}</div>}
                    </div>
                  )}
                </div>
              </div>

              {/* Баримт бичиг */}
              <div className="panel">
                <div className="field-label">Баримт бичиг</div>
                <table>
                  <thead>
                    <tr><th>Төрөл</th><th>Төлөв</th><th>Хүчинтэй</th><th>Ирсэн</th></tr>
                  </thead>
                  <tbody>
                    {REQUIRED_DOCS.map((type) => {
                      const doc = d.documents.find((x) => x.type === type);
                      return (
                        <tr key={type}>
                          <td>{documentTypeLabel[type] ?? type}</td>
                          <td>
                            {doc ? (
                              <>
                                <Badge status={doc.status} label={documentStatusLabel[doc.status]} />
                                {doc.rejectReason && <div className="meta">{doc.rejectReason}</div>}
                              </>
                            ) : <span className="muted">Илгээгээгүй</span>}
                          </td>
                          <td className="nowrap muted">
                            {doc?.expiresAt ? (
                              <span className={new Date(doc.expiresAt) < new Date() ? 'neg' : ''}>{dt(doc.expiresAt).slice(0, 10)}</span>
                            ) : '—'}
                          </td>
                          <td className="nowrap muted">{doc ? dt(doc.createdAt) : '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {d.documents.some((x) => x.status === 'PENDING') && (
                  <div style={{ marginTop: 8 }}>
                    <Link className="link" to="/documents">Баримт хянах хуудас руу →</Link>
                  </div>
                )}
              </div>

              {/* Сүүлийн аялал */}
              <div className="panel">
                <div className="field-label">Сүүлийн аялал · {d.trips.length}</div>
                {d.trips.length === 0 ? (
                  <div className="muted">Аялал хийгээгүй</div>
                ) : (
                  <table>
                    <thead><tr><th>Код</th><th>Чиглэл</th><th>Төлөв</th><th className="num">Дүн</th><th>Огноо</th></tr></thead>
                    <tbody>
                      {d.trips.map((t) => (
                        <tr key={t.id}>
                          <td className="nowrap"><Link className="link" to={`/trips?trip=${t.id}`}>{t.code}</Link></td>
                          <td style={{ maxWidth: 240 }}>
                            <div className="ellipsis" title={t.pickupAddress}>{t.pickupAddress}</div>
                            <div className="muted ellipsis" title={t.dropoffAddress}>→ {t.dropoffAddress}</div>
                          </td>
                          <td><Badge status={t.status} label={tripStatusLabel[t.status]} /></td>
                          <td className="num nowrap">{mnt(t.finalFare ?? t.estimatedFare)}</td>
                          <td className="nowrap muted">{dt(t.requestedAt)}</td>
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
