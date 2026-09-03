import { useEffect, useState } from 'react';
import { api, fetchBlobUrl } from '../api/client';
import { useAsync } from '../api/hooks';
import type { PendingDocument } from '../api/types';
import { AsyncState, Pager } from '../components/ui';
import { documentTypeLabel, dt, fileSize, phone } from '../components/format';

const TAKE = 20;

export default function DocumentsPage() {
  const [skip, setSkip] = useState(0);
  const [open, setOpen] = useState<PendingDocument | null>(null);

  const queue = useAsync(
    () => api.get<{ items: PendingDocument[]; total: number }>(
      '/admin/documents/pending', { take: TAKE, skip },
    ),
    [skip],
  );

  return (
    <>
      <h1 className="page-title">Баримт бичгийн хяналт</h1>
      <p className="page-sub">Жолоочийн байршуулсан баримтыг батлах, татгалзах</p>

      <AsyncState
        loading={queue.loading}
        error={queue.error}
        empty={queue.data?.items.length === 0}
        emptyText="Хянагдахыг хүлээж буй баримт байхгүй байна"
      >
        <table>
          <thead>
            <tr>
              <th>Жолооч</th>
              <th>Баримт</th>
              <th>Хэмжээ</th>
              <th>Ирсэн</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {queue.data?.items.map((d) => (
              <tr key={d.id}>
                <td>
                  <strong>{d.driver.user.name ?? phone(d.driver.user.phone)}</strong>
                  <div className="muted" style={{ fontSize: 11 }}>{phone(d.driver.user.phone)}</div>
                </td>
                <td>{documentTypeLabel[d.type] ?? d.type}</td>
                <td>{fileSize(d.sizeBytes)}</td>
                <td>{dt(d.createdAt)}</td>
                <td>
                  <button className="sm" onClick={() => setOpen(d)}>Хянах</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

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
      setError(e instanceof Error ? e.message : 'Хадгалж чадсангүй');
    } finally {
      setSaving(false);
    }
  };

  const isPdf = doc.mimeType === 'application/pdf';

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="toolbar">
          <strong>{documentTypeLabel[doc.type] ?? doc.type}</strong>
          <div className="spacer" />
          <button className="sm" onClick={onClose}>Хаах</button>
        </div>

        <div className="panel">
          <div className="muted" style={{ fontSize: 13 }}>
            {doc.driver.user.name ?? '-'} · {phone(doc.driver.user.phone)}
            <br />
            Үнэмлэхний дугаар: {doc.driver.licenseNumber}
            <br />
            Ирсэн: {dt(doc.createdAt)} · {fileSize(doc.sizeBytes)}
            {doc.expiresAt && <><br />Хүчинтэй хугацаа: {dt(doc.expiresAt)}</>}
          </div>
        </div>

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

          {error && <div className="state error" style={{ marginTop: 8 }}>{error}</div>}

          <div className="toolbar" style={{ marginTop: 12, marginBottom: 0 }}>
            <button
              className="sm danger"
              disabled={saving}
              onClick={() => void review('REJECTED')}
            >
              Татгалзах
            </button>
            <div className="spacer" />
            <button disabled={saving} onClick={() => void review('APPROVED')}>
              {saving ? 'Хадгалж байна...' : 'Батлах'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
