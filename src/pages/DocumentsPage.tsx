import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, api, fetchBlobUrl } from '../api/client';
import { useAsync } from '../api/hooks';
import type { DocumentStatus, DriverDocuments, PendingDocument } from '../api/types';
import { AsyncState, Badge, Pager } from '../components/ui';
import { documentStatusLabel, documentTypeLabel, driverStatusLabel, dt, fileSize, phone } from '../components/format';

const TAKE = 20;
type Filter = DocumentStatus | 'ALL';

export default function DocumentsPage() {
  const [filter, setFilter] = useState<Filter>('PENDING');
  const [skip, setSkip] = useState(0);
  const [open, setOpen] = useState<PendingDocument | null>(null);

  useEffect(() => { setSkip(0); }, [filter]);

  const queue = useAsync(
    () => api.get<{ items: PendingDocument[]; total: number }>(
      '/admin/documents', { status: filter === 'ALL' ? undefined : filter, take: TAKE, skip },
    ),
    [filter, skip],
  );

  return (
    <>
      <h1 className="page-title">Баримт бичгийн хяналт</h1>
      <p className="page-sub">
        Жолоочийн байршуулсан баримтыг батлах, татгалзах — сүүлд ирсэн нь эхэндээ
        {queue.data ? ` · ${queue.data.total}` : ''}
      </p>

      <div className="toolbar">
        <div className="tabs">
          {([['PENDING', 'Хүлээгдэж буй'], ['APPROVED', 'Батлагдсан'], ['REJECTED', 'Татгалзсан'], ['ALL', 'Бүгд']] as const).map(([v, label]) => (
            <button key={v} className={filter === v ? 'active' : ''} onClick={() => setFilter(v)}>{label}</button>
          ))}
        </div>
        <div className="spacer" />
        <button onClick={() => void queue.reload()}>Шинэчлэх</button>
      </div>

      <AsyncState
        loading={queue.loading}
        error={queue.error}
        empty={queue.data?.items.length === 0}
        emptyText={filter === 'PENDING' ? 'Хянагдахыг хүлээж буй баримт байхгүй байна' : 'Баримт олдсонгүй'}
      >
        <div className={`table-wrap ${queue.refreshing ? 'dim' : ''}`}>
          <table>
            <thead>
              <tr>
                <th>Жолооч</th>
                <th>Баримт</th>
                <th>Төлөв</th>
                <th>Хэмжээ</th>
                <th>Ирсэн</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {queue.data?.items.map((d) => (
                <tr key={d.id} className="clickable" onClick={() => setOpen(d)}>
                  <td>
                    <strong>{d.driver.user.name ?? 'Нэргүй жолооч'}</strong>
                    <div className="muted">{phone(d.driver.user.phone)} · {driverStatusLabel[d.driver.status] ?? d.driver.status}</div>
                  </td>
                  <td>
                    {documentTypeLabel[d.type] ?? d.type}
                    {d.expiresAt && (
                      <div className={`meta ${new Date(d.expiresAt) < new Date() ? 'neg' : ''}`}>
                        хүчинтэй {dt(d.expiresAt).slice(0, 10)}
                      </div>
                    )}
                  </td>
                  <td>
                    <Badge status={d.status} label={documentStatusLabel[d.status]} />
                    {d.rejectReason && <div className="meta">{d.rejectReason}</div>}
                  </td>
                  <td className="nowrap muted">{fileSize(d.sizeBytes)}</td>
                  <td className="nowrap muted">
                    {dt(d.createdAt)}
                    {d.reviewedAt && <div className="meta">хянасан {dt(d.reviewedAt)}</div>}
                  </td>
                  <td>
                    <button className="sm" onClick={(e) => { e.stopPropagation(); setOpen(d); }}>
                      {d.status === 'PENDING' ? 'Хянах' : 'Үзэх'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {queue.data && (
          <Pager skip={skip} take={TAKE} total={queue.data.total} onChange={setSkip} />
        )}
      </AsyncState>

      {open && (
        <ReviewDrawer
          doc={open}
          onClose={() => setOpen(null)}
          onDone={() => {
            setOpen(null);
            void queue.reload();
          }}
        />
      )}
    </>
  );
}

function ReviewDrawer({
  doc,
  onClose,
  onDone,
}: {
  doc: PendingDocument;
  onClose: () => void;
  onDone: () => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Жолоочийн бусад баримт — бүрэн эсэхийг нэг дор харна
  const others = useAsync(() => api.get<DriverDocuments>(`/admin/drivers/${doc.driver.id}/documents`), [doc.driver.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Файлыг токентой татаж, түр холбоос үүсгэнэ
  useEffect(() => {
    let revoke: string | null = null;
    let cancelled = false;

    fetchBlobUrl(`/drivers/documents/${doc.id}/file`)
      .then((u) => {
        if (cancelled) {
          URL.revokeObjectURL(u);
          return;
        }
        revoke = u;
        setUrl(u);
      })
      .catch(() => !cancelled && setLoadError('Файлыг үзүүлж чадсангүй'));

    return () => {
      cancelled = true;
      if (revoke) URL.revokeObjectURL(revoke);
    };
  }, [doc.id]);

  const review = async (status: 'APPROVED' | 'REJECTED') => {
    if (status === 'REJECTED' && reason.trim().length < 3) {
      setError('Татгалзсан шалтгааныг бичнэ үү');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const r = await api.post<{ driverApproved: boolean }>(
        `/admin/documents/${doc.id}/review`,
        { status, reason: status === 'REJECTED' ? reason.trim() : undefined },
      );
      if (r.driverApproved) {
        alert('Бүх баримт бүрдсэн тул жолоочийн бүртгэл баталгаажлаа.');
      }
      onDone();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Хадгалж чадсангүй');
    } finally {
      setSaving(false);
    }
  };

  const isPdf = doc.mimeType === 'application/pdf';
  const REASONS = ['Зураг бүдэг байна, дахин авна уу', 'Баримтын хугацаа дууссан', 'Бүх талбар харагдахгүй байна', 'Өөр хүний баримт байна'];

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="toolbar">
          <strong style={{ fontSize: 18 }}>{documentTypeLabel[doc.type] ?? doc.type}</strong>
          <Badge status={doc.status} label={documentStatusLabel[doc.status]} />
          <div className="spacer" />
          {url && <a className="link" href={url} target="_blank" rel="noreferrer">Шинэ цонхонд ↗</a>}
          <button className="sm" onClick={onClose}>Хаах</button>
        </div>

        <div className="kv-grid">
          <div className="panel">
            <div className="field-label">Жолооч</div>
            <div><strong>{doc.driver.user.name ?? 'Нэргүй'}</strong> · {phone(doc.driver.user.phone)}</div>
            <div className="muted">
              Үнэмлэх: {doc.driver.licenseNumber} · {driverStatusLabel[doc.driver.status] ?? doc.driver.status}
            </div>
            <div style={{ marginTop: 6 }}>
              <Link className="link" to={`/drivers?driver=${doc.driver.id}`}>Жолоочийн профайл →</Link>
            </div>
          </div>
          <div className="panel">
            <div className="field-label">Файл</div>
            <div className="muted">
              Ирсэн: {dt(doc.createdAt)} · {fileSize(doc.sizeBytes)} · {isPdf ? 'PDF' : 'зураг'}
              {doc.expiresAt && <><br />Хүчинтэй хугацаа: {dt(doc.expiresAt).slice(0, 10)}</>}
              {doc.reviewedAt && <><br />Хянасан: {dt(doc.reviewedAt)}</>}
              {doc.rejectReason && <><br />Шалтгаан: {doc.rejectReason}</>}
            </div>
          </div>
        </div>

        {/* Бусад баримтын төлөв */}
        {others.data && (
          <div className="row" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
            <span className="muted">Бусад баримт:</span>
            {others.data.documents.filter((o) => o.id !== doc.id).map((o) => (
              <Badge key={o.id} status={o.status} label={`${documentTypeLabel[o.type] ?? o.type}: ${documentStatusLabel[o.status]}`} />
            ))}
            {others.data.missing.map((t) => (
              <Badge key={t} status="NONE" label={`${documentTypeLabel[t] ?? t}: илгээгээгүй`} />
            ))}
            {others.data.complete && <Badge status="APPROVED" label="Бүх баримт бүрэн" />}
          </div>
        )}

        <div className="doc-preview">
          {loadError ? (
            <div className="state error">{loadError}</div>
          ) : !url ? (
            <div className="state">Ачаалж байна...</div>
          ) : isPdf ? (
            <iframe src={url} title="Баримт" />
          ) : (
            <img src={url} alt="Баримт" />
          )}
        </div>

        {doc.status === 'PENDING' ? (
          <div className="panel" style={{ marginTop: 20 }}>
            <label className="muted" style={{ fontSize: 13 }}>
              Татгалзах бол шалтгаанаа бичнэ үү — жолоочид мэдэгдэл болж очно
            </label>
            <input
              style={{ width: '100%', marginTop: 6 }}
              placeholder="Ж: Зураг бүдэг байна, дахин авна уу"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <div className="chips">
              {REASONS.map((r) => (
                <button key={r} className="chip" type="button" onClick={() => setReason(r)}>{r}</button>
              ))}
            </div>

            {error && <div className="state error" style={{ marginTop: 8, padding: 8 }}>{error}</div>}

            <div className="toolbar" style={{ marginTop: 12, marginBottom: 0 }}>
              <button className="sm danger" disabled={saving} onClick={() => void review('REJECTED')}>
                Татгалзах
              </button>
              <div className="spacer" />
              <button className="primary" disabled={saving} onClick={() => void review('APPROVED')}>
                {saving ? 'Хадгалж байна...' : 'Батлах'}
              </button>
            </div>
          </div>
        ) : (
          <p className="muted" style={{ marginTop: 16 }}>
            Энэ баримт аль хэдийн хянагдсан. Жолооч шинээр илгээвэл хүлээгдэж буй жагсаалтад дахин орно.
          </p>
        )}
      </div>
    </div>
  );
}
