import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, api } from '../api/client';
import { useAsync } from '../api/hooks';
import type { DriverDetail, DriverDocument, DriverStatus, PendingDocument } from '../api/types';
import { AsyncState, Badge } from './ui';
import DocumentReviewDrawer from './DocumentReviewDrawer';
import {
  documentStatusLabel, documentLabel, documentTypeLabel, driverStatusLabel, dt, genderLabel, mnt, phone,
  ratingTagLabel, tierLabel, tripStatusLabel,
} from './format';
import type { Feedback } from '../api/types';
import VehicleClassReview from './VehicleClassReview';
import { confirmDialog, noticeDialog } from './confirm';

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
  const [reviewDoc, setReviewDoc] = useState<PendingDocument | null>(null);
  const feedback = useAsync(() => showFeedback ? api.get<{ items: Feedback[] }>(`/admin/drivers/${driverId}/feedback`) : Promise.resolve({ items: [] as Feedback[] }), [driverId, showFeedback]);

  const saveCommission = async () => {
    const v = commissionEdit === '' ? null : Number(commissionEdit);
    // Бутархай байж болно (12.5) — 2 орон хүртэл
    if (v !== null && (!Number.isFinite(v) || Math.abs(v * 100 - Math.round(v * 100)) > 1e-6 || v < 0 || v > 50)) { setError('Хувь 0–50 хооронд, бутархай 2 орон хүртэл'); return; }
    setSaving(true); setError(null);
    try {
      await api.patch(`/admin/drivers/${driverId}/commission`, { commissionPercent: v });
      setCommissionEdit(null);
      await driver.reload();
      onChanged?.();
    } catch (e) { setError(e instanceof ApiError ? e.message : 'Хадгалж чадсангүй'); } finally { setSaving(false); }
  };

  const remove = async () => {
    if (!await confirmDialog({ title: 'Жолоочийн бүртгэлийг устгах уу?', subject: who(), body: 'Түдгэлзүүлж, нэвтрэх боломжгүй болгоно; аялалын түүх хадгалагдана.', confirmLabel: 'Устгах', tone: 'danger' })) return;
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
  /** Баталгаажуулах цонхонд харуулах «хэн» */
  const who = () => (d ? `${d.user.name ?? 'Нэргүй'} · ${phone(d.user.phone)}` : undefined);

  /** Хяналтын цонхонд өгөх хэлбэр — жолоочийн мэдээллийг хавсаргана */
  const toPending = (doc: DriverDocument): PendingDocument => ({
    ...doc, driverId: driverId,
    driver: { id: driverId, status: d?.status ?? 'PENDING', licenseNumber: d?.licenseNumber ?? '', user: { phone: d?.user.phone ?? '', name: d?.user.name ?? null } },
  });
  // Тал бүрийн сүүлийн хувилбар л хүлээгдэж буйд тоологдоно
  const latestDocs = (() => {
    const m = new Map<string, DriverDocument>();
    for (const doc of d?.documents ?? []) { const k = `${doc.type}:${doc.slot ?? ''}`; if (!m.has(k)) m.set(k, doc); }
    return [...m.values()];
  })();
  const pendingDocs = latestDocs.filter((x) => x.status === 'PENDING');

  const approveAllDocs = async () => {
    if (!await confirmDialog({ title: `${pendingDocs.length} баримтыг бүгдийг нь батлах уу?`, subject: who(), body: 'Бүх шаардлагатай баримт бүрдвэл жолоочийн бүртгэл автоматаар баталгаажна.', confirmLabel: 'Бүгдийг батлах' })) return;
    setSaving(true); setError(null);
    try {
      const r = await api.post<{ driverApproved: boolean }>('/admin/documents/review-many', { documentIds: pendingDocs.map((x) => x.id), status: 'APPROVED' });
      if (r.driverApproved) void noticeDialog('Жолоочийн бүртгэл баталгаажлаа', 'Бүх шаардлагатай баримт бүрдсэн.');
      await driver.reload();
      onChanged?.();
    } catch (e) { setError(e instanceof ApiError ? e.message : 'Батлаж чадсангүй'); } finally { setSaving(false); }
  };

  const setStatus = async (next: DriverStatus) => {
    const ask: Record<DriverStatus, { title: string; body?: string; confirmLabel: string; tone?: 'danger' }> = {
      APPROVED: {
        title: 'Жолоочийг батлах уу?',
        body: d?.vehicles.some((v) => (v.approvedClasses ?? []).length === 0)
          ? 'Анхаар: машины ангилал хараахан баталгаажаагүй — «Машин» хэсэгт ангиллыг нь батлах хүртэл жолооч ээлж эхлүүлж чадахгүй.'
          : 'Онлайн болж дуудлага авах боломжтой болно.',
        confirmLabel: 'Батлах',
      },
      REJECTED: { title: 'Бүртгэлийг татгалзах уу?', confirmLabel: 'Татгалзах', tone: 'danger' },
      SUSPENDED: { title: 'Жолоочийг түдгэлзүүлэх үү?', body: 'Онлайн байвал шууд офлайн болно.', confirmLabel: 'Түдгэлзүүлэх', tone: 'danger' },
      PENDING: { title: 'Дахин хянагдах төлөвт шилжүүлэх үү?', confirmLabel: 'Шилжүүлэх' },
    };
    if (!await confirmDialog({ ...ask[next], subject: who() })) return;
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
                      <input type="number" min={0} max={50} step={0.5} value={commissionEdit} onChange={(e) => setCommissionEdit(e.target.value)} style={{ width: 70 }} placeholder="—" />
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
                      <div><strong>{v.plateNumber}</strong> · {v.make} {v.model}</div>
                      <div className="muted">{v.year} · {v.color}{v.seats ? ` · ${v.seats} суудал` : ''}</div>
                      {/* Жолоочийн хүссэн ангиллыг эндээс батална — баталгаажаагүй бол ээлж эхлэхгүй */}
                      <div style={{ marginTop: 8 }}>
                        <VehicleClassReview key={`${v.id}:${(v.approvedClasses ?? []).join()}:${(v.requestedClasses ?? []).join()}`} vehicle={v} onSaved={() => { void driver.reload(); onChanged?.(); }} />
                      </div>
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

              {/* Баримт бичиг — энд шууд батлах/татгалзах боломжтой */}
              <div className="panel">
                <div className="toolbar" style={{ marginBottom: 8 }}>
                  <div className="field-label" style={{ marginBottom: 0 }}>Баримт бичиг · {d.documents.length}</div>
                  <div className="spacer" />
                  {pendingDocs.length > 0 && (
                    <>
                      <button className="sm" onClick={() => setReviewDoc(toPending(pendingDocs[0]))}>Дараалан хянах ({pendingDocs.length})</button>
                      {pendingDocs.length > 1 && <button className="primary sm" disabled={saving} onClick={() => void approveAllDocs()}>Бүгдийг батлах</button>}
                    </>
                  )}
                  <Link className="link" to={`/documents?q=${encodeURIComponent(d.user.phone)}&status=ALL`}>Баримтын хуудас →</Link>
                </div>
                <table>
                  <thead>
                    <tr><th>Төрөл</th><th>Төлөв</th><th>Хүчинтэй</th><th>Ирсэн</th><th>Хянасан</th><th></th></tr>
                  </thead>
                  <tbody>
                    {d.documents.map((doc) => (
                        <tr key={doc.id} className="clickable" onClick={() => setReviewDoc(toPending(doc))}>
                          <td>{documentLabel(doc)}</td>
                          <td>
                            <Badge status={doc.status} label={documentStatusLabel[doc.status]} />
                            {doc.rejectReason && <div className="meta">{doc.rejectReason}</div>}
                          </td>
                          <td className="nowrap muted">
                            {doc.expiresAt ? (
                              <span className={new Date(doc.expiresAt) < new Date() ? 'neg' : ''}>{dt(doc.expiresAt).slice(0, 10)}</span>
                            ) : '—'}
                          </td>
                          <td className="nowrap muted">{dt(doc.createdAt)}</td>
                          <td className="nowrap muted">{doc.reviewedAt ? dt(doc.reviewedAt) : '—'}</td>
                          <td className="nowrap">
                            <button className={doc.status === 'PENDING' ? 'primary sm' : 'sm'} onClick={(e) => { e.stopPropagation(); setReviewDoc(toPending(doc)); }}>
                              {doc.status === 'PENDING' ? 'Хянах' : 'Үзэх'}
                            </button>
                          </td>
                        </tr>
                    ))}
                    {REQUIRED_DOCS.filter((type) => !d.documents.some((x) => x.type === type)).map((type) => (
                      <tr key={type}>
                        <td>{documentTypeLabel[type] ?? type}</td>
                        <td><span className="muted">Илгээгээгүй</span></td>
                        <td className="nowrap muted">—</td>
                        <td className="nowrap muted">—</td>
                        <td className="nowrap muted">—</td>
                        <td></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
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
      {reviewDoc && d && (
        <DocumentReviewDrawer
          doc={reviewDoc}
          queue={latestDocs.map(toPending)}
          onClose={() => setReviewDoc(null)}
          onReviewed={() => { void driver.reload(); onChanged?.(); }}
        />
      )}
    </div>
  );
}
