import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, api, fetchBlobUrl } from '../api/client';
import { useAsync } from '../api/hooks';
import type { DriverDocuments, PendingDocument } from '../api/types';
import { Badge } from './ui';
import { confirmDialog, noticeDialog } from './confirm';
import { documentLabel, documentStatusLabel, documentTypeLabel, driverStatusLabel, dt, fileSize, phone } from './format';

const REASONS = ['Зураг бүдэг байна, дахин авна уу', 'Баримтын хугацаа дууссан', 'Бүх талбар харагдахгүй байна', 'Өөр хүний баримт байна'];

/**
 * Нэг баримтыг хянах цонх — Баримт бичгийн хуудас, жолоочийн цонх хоёуланд ашиглана.
 * `queue` өгвөл баталсны дараа тухайн жагсаалтын дараагийн хүлээгдэж буй баримт руу өөрөө шилжинэ
 * (нэг жолоочийн 11 зургийг дараалан хянахад товч дарах хэрэггүй).
 */
export default function DocumentReviewDrawer({
  doc: initial,
  queue,
  onClose,
  onReviewed,
}: {
  doc: PendingDocument;
  queue?: PendingDocument[];
  onClose: () => void;
  /** Хяналт бүрийн дараа (жагсаалт шинэчлэх); driverApproved — жолооч бүрэн баталгаажсан */
  onReviewed: (r: { driverApproved: boolean }) => void;
}) {
  const [doc, setDoc] = useState(initial);
  useEffect(() => setDoc(initial), [initial]);
  const [url, setUrl] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reviewedIds, setReviewedIds] = useState<string[]>([]);

  // Жолоочийн бусад баримт — бүрэн эсэхийг нэг дор харна
  const others = useAsync(() => api.get<DriverDocuments>(`/admin/drivers/${doc.driver.id}/documents`), [doc.driver.id, reviewedIds.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Файлыг токентой татаж, түр холбоос үүсгэнэ
  useEffect(() => {
    let revoke: string | null = null;
    let cancelled = false;
    setUrl(null); setLoadError(null); setReason(''); setError(null);
    fetchBlobUrl(`/drivers/documents/${doc.id}/file`)
      .then((u) => { if (cancelled) { URL.revokeObjectURL(u); return; } revoke = u; setUrl(u); })
      .catch(() => !cancelled && setLoadError('Файлыг үзүүлж чадсангүй'));
    return () => { cancelled = true; if (revoke) URL.revokeObjectURL(revoke); };
  }, [doc.id]);

  const pendingQueue = (queue ?? []).filter((q) => q.status === 'PENDING' && !reviewedIds.includes(q.id));
  const idx = pendingQueue.findIndex((q) => q.id === doc.id);
  const next = idx >= 0 ? pendingQueue[idx + 1] ?? pendingQueue[0] : pendingQueue[0];
  const nextDoc = next && next.id !== doc.id ? next : null;

  const review = async (status: 'APPROVED' | 'REJECTED') => {
    if (status === 'REJECTED' && reason.trim().length < 3) { setError('Татгалзсан шалтгааныг бичнэ үү'); return; }
    // Шууд батлахгүй — юуг, хэний баримтыг гэдгийг харуулж асууна (2026-12-22)
    const subject = `${documentLabel(doc)}\n${doc.driver.user.name ?? 'Нэргүй'} · ${phone(doc.driver.user.phone)}`;
    const ok = status === 'APPROVED'
      ? await confirmDialog({ title: 'Баримтыг батлах уу?', subject, body: 'Бүх шаардлагатай баримт бүрдвэл жолоочийн бүртгэл автоматаар баталгаажна.', confirmLabel: 'Батлах' })
      : await confirmDialog({ title: 'Баримтыг татгалзах уу?', subject, body: `Шалтгаан: ${reason.trim()}\n\nЖолоочид мэдэгдэл болж очно.`, confirmLabel: 'Татгалзах', tone: 'danger' });
    if (!ok) return;
    setSaving(true); setError(null);
    try {
      const r = await api.post<{ driverApproved: boolean }>(`/admin/documents/${doc.id}/review`, { status, reason: status === 'REJECTED' ? reason.trim() : undefined });
      setReviewedIds((ids) => [...ids, doc.id]);
      onReviewed(r);
      if (r.driverApproved) {
        void noticeDialog('Жолоочийн бүртгэл баталгаажлаа', 'Бүх шаардлагатай баримт бүрдсэн.');
        onClose();
      } else if (nextDoc) {
        setDoc(nextDoc);
      } else {
        onClose();
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Хадгалж чадсангүй');
    } finally {
      setSaving(false);
    }
  };

  const isPdf = doc.mimeType === 'application/pdf';
  const expired = doc.expiresAt ? new Date(doc.expiresAt) < new Date() : false;

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="toolbar">
          <strong style={{ fontSize: 18 }}>{documentLabel(doc)}</strong>
          <Badge status={doc.status} label={documentStatusLabel[doc.status]} />
          {pendingQueue.length > 1 && idx >= 0 && <span className="muted">{idx + 1} / {pendingQueue.length} хүлээгдэж буй</span>}
          <div className="spacer" />
          {nextDoc && <button className="sm" onClick={() => setDoc(nextDoc)}>Дараагийнх →</button>}
          {url && <a className="link" href={url} target="_blank" rel="noreferrer">Шинэ цонхонд ↗</a>}
          <button className="sm" onClick={onClose}>Хаах</button>
        </div>

        <div className="kv-grid">
          <div className="panel">
            <div className="field-label">Жолооч</div>
            <div><strong>{doc.driver.user.name ?? 'Нэргүй'}</strong> · {phone(doc.driver.user.phone)}</div>
            <div className="muted">Үнэмлэх: {doc.driver.licenseNumber} · {driverStatusLabel[doc.driver.status] ?? doc.driver.status}</div>
            <div style={{ marginTop: 6 }}><Link className="link" to={`/drivers?driver=${doc.driver.id}`}>Жолоочийн профайл →</Link></div>
          </div>
          <div className="panel">
            <div className="field-label">Файл</div>
            <div className="muted">
              Ирсэн: {dt(doc.createdAt)} · {fileSize(doc.sizeBytes)} · {isPdf ? 'PDF' : 'зураг'}
              {doc.expiresAt && <><br />Хүчинтэй хугацаа: <span className={expired ? 'neg' : ''}>{dt(doc.expiresAt).slice(0, 10)}{expired ? ' — дууссан' : ''}</span></>}
              {doc.reviewedAt && <><br />Хянасан: {dt(doc.reviewedAt)}</>}
              {doc.rejectReason && <><br />Шалтгаан: {doc.rejectReason}</>}
            </div>
          </div>
        </div>

        {others.data && (
          <div className="row" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
            <span className="muted">Бусад баримт:</span>
            {others.data.documents.filter((o) => o.id !== doc.id).map((o) => (
              <Badge key={o.id} status={o.status} label={`${documentLabel(o)}: ${documentStatusLabel[o.status]}`} />
            ))}
            {others.data.missing.map((t) => <Badge key={t} status="NONE" label={`${documentTypeLabel[t] ?? t}: илгээгээгүй`} />)}
            {others.data.complete && <Badge status="APPROVED" label="Бүх баримт бүрэн" />}
          </div>
        )}

        <div className="doc-preview">
          {loadError ? <div className="state error">{loadError}</div>
            : !url ? <div className="state">Ачаалж байна...</div>
            : isPdf ? <iframe src={url} title="Баримт" />
            : <img src={url} alt="Баримт" />}
        </div>

        {doc.status === 'PENDING' ? (
          <div className="panel" style={{ marginTop: 20 }}>
            <label className="muted" style={{ fontSize: 13 }}>Татгалзах бол шалтгаанаа бичнэ үү — жолоочид мэдэгдэл болж очно</label>
            <input style={{ width: '100%', marginTop: 6 }} placeholder="Ж: Зураг бүдэг байна, дахин авна уу" value={reason} onChange={(e) => setReason(e.target.value)} />
            <div className="chips">
              {REASONS.map((r) => <button key={r} className="chip" type="button" onClick={() => setReason(r)}>{r}</button>)}
            </div>
            {error && <div className="state error" style={{ marginTop: 8, padding: 8 }}>{error}</div>}
            <div className="toolbar" style={{ marginTop: 12, marginBottom: 0 }}>
              <button className="sm danger" disabled={saving} onClick={() => void review('REJECTED')}>Татгалзах</button>
              <div className="spacer" />
              {nextDoc && <span className="muted">Баталсны дараа дараагийнх руу шилжинэ</span>}
              <button className="primary" disabled={saving} onClick={() => void review('APPROVED')}>{saving ? 'Хадгалж байна...' : 'Батлах'}</button>
            </div>
          </div>
        ) : (
          <p className="muted" style={{ marginTop: 16 }}>Энэ баримт аль хэдийн хянагдсан. Жолооч шинээр илгээвэл хүлээгдэж буй жагсаалтад дахин орно.</p>
        )}
      </div>
    </div>
  );
}
