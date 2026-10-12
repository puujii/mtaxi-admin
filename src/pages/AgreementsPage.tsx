import { useEffect, useState } from 'react';
import { ApiError, api } from '../api/client';
import { useAsync } from '../api/hooks';
import { AsyncState, Badge } from '../components/ui';
import { dt } from '../components/format';

interface AgreementTemplate {
  id: string;
  version: number;
  title: string;
  body: string;
  isActive: boolean;
  createdAt: string;
  acceptances: number;
}

/**
 * Жолоочийн үйлчилгээний гэрээ. Хувилбар бүр хэвээр хадгалагдана — жолооч
 * юуг зөвшөөрснийг нотлохын тулд хуучин текстийг засах боломжгүй.
 * Шинэ хувилбар нийтлэхэд бүх жолооч дахин зөвшөөрөх шаардлагатай болно.
 */
export default function AgreementsPage() {
  const list = useAsync(() => api.get<{ items: AgreementTemplate[]; pendingDrivers: number }>('/admin/agreements'), []);
  const current = list.data?.items.find((t) => t.isActive) ?? null;
  const [editing, setEditing] = useState(false);
  const [viewing, setViewing] = useState<AgreementTemplate | null>(null);

  return (
    <>
      <h1 className="page-title">Жолоочийн гэрээ</h1>
      <p className="page-sub">
        Жолооч онлайн болохоос өмнө идэвхтэй хувилбарыг уншиж, OTP-оор баталгаажуулан зөвшөөрнө
      </p>

      <AsyncState loading={list.loading} error={list.error}>
        {list.data && (
          <div className="cards" style={{ marginBottom: 20 }}>
            <div className="card">
              <div className="label">Идэвхтэй хувилбар</div>
              <div className="value">{current ? `v${current.version}` : '—'}</div>
              <div className="meta">{current ? `нийтэлсэн ${dt(current.createdAt)}` : 'гэрээ нийтлээгүй'}</div>
            </div>
            <div className="card">
              <div className="label">Зөвшөөрсөн жолооч</div>
              <div className="value">{current?.acceptances ?? 0}</div>
              <div className="meta">идэвхтэй хувилбарыг</div>
            </div>
            <div className="card">
              <div className="label">Зөвшөөрөөгүй</div>
              <div className={`value ${list.data.pendingDrivers > 0 ? 'warn-text' : ''}`}>{list.data.pendingDrivers}</div>
              <div className="meta">баталгаажсан ч дараагийн онлайнд зөвшөөрнө</div>
            </div>
          </div>
        )}

        {!current && !editing && (
          <div className="panel">
            Идэвхтэй гэрээ байхгүй — жолоочид гэрээгүй ажиллаж байна. Нийтэлмэгц бүх жолооч
            дараагийн удаа онлайн болохдоо зөвшөөрөх шаардлагатай болно.
          </div>
        )}

        {!editing && (
          <div className="toolbar">
            <button className="primary" onClick={() => setEditing(true)}>
              {current ? 'Шинэ хувилбар нийтлэх' : 'Гэрээ нийтлэх'}
            </button>
            {current && <button onClick={() => setViewing(current)}>Идэвхтэйг унших</button>}
          </div>
        )}

        {editing && (
          <Editor
            base={current}
            onCancel={() => setEditing(false)}
            onPublished={() => {
              setEditing(false);
              void list.reload();
            }}
          />
        )}

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Хувилбар</th>
                <th>Гарчиг</th>
                <th>Нийтэлсэн</th>
                <th className="num">Зөвшөөрсөн жолооч</th>
                <th>Төлөв</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {list.data?.items.map((t) => (
                <tr key={t.id} className="clickable" onClick={() => setViewing(t)}>
                  <td className="nowrap"><strong>v{t.version}</strong></td>
                  <td>
                    {t.title}
                    <div className="meta">{t.body.length.toLocaleString()} тэмдэгт</div>
                  </td>
                  <td className="nowrap muted">{dt(t.createdAt)}</td>
                  <td className="num">{t.acceptances}</td>
                  <td>{t.isActive ? <Badge status="APPROVED" label="Идэвхтэй" /> : <Badge status="NONE" label="Хуучин" />}</td>
                  <td>
                    <button className="sm" onClick={(e) => { e.stopPropagation(); setViewing(t); }}>Унших</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </AsyncState>

      {viewing && <Viewer template={viewing} onClose={() => setViewing(null)} />}
    </>
  );
}

function Viewer({ template, onClose }: { template: AgreementTemplate; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="toolbar">
          <strong style={{ fontSize: 18 }}>v{template.version} · {template.title}</strong>
          {template.isActive ? <Badge status="APPROVED" label="Идэвхтэй" /> : <Badge status="NONE" label="Хуучин" />}
          <div className="spacer" />
          <button className="sm" onClick={onClose}>Хаах</button>
        </div>
        <div className="meta" style={{ marginBottom: 12 }}>
          Нийтэлсэн {dt(template.createdAt)} · зөвшөөрсөн {template.acceptances} жолооч · {template.body.length.toLocaleString()} тэмдэгт
        </div>
        <pre className="agreement-body" style={{ maxHeight: 'none' }}>{template.body}</pre>
      </div>
    </div>
  );
}

function Editor({
  base,
  onCancel,
  onPublished,
}: {
  base: AgreementTemplate | null;
  onCancel: () => void;
  onPublished: () => void;
}) {
  const [title, setTitle] = useState(base?.title ?? 'Жолоочийн үйлчилгээний гэрээ');
  const [body, setBody] = useState(base?.body ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const unchanged = base != null && body.trim() === base.body.trim() && title.trim() === base.title.trim();

  const publish = async () => {
    // Буцаах боломжгүй, бүх жолоочид нөлөөлнө — заавал баталгаажуулна
    const ok = window.confirm(
      'Шинэ хувилбар нийтлэх үү?\n\nБүх жолооч дараагийн удаа онлайн болохдоо энэ гэрээг дахин зөвшөөрөх шаардлагатай болно. Нийтэлсэн хувилбарыг засах боломжгүй.',
    );
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      await api.post('/admin/agreements', { title, body });
      onPublished();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Алдаа гарлаа');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card" style={{ marginBottom: 24 }}>
      <label className="field-label">Гарчиг</label>
      <input value={title} onChange={(e) => setTitle(e.target.value)} style={{ width: '100%', marginBottom: 12 }} />
      <label className="field-label">Гэрээний текст</label>
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={22}
        style={{ width: '100%', lineHeight: 1.5, marginBottom: 12 }}
        placeholder="Гэрээний бүрэн текст. Аппд яг энэ хэлбэрээр харагдана."
      />
      <p className="muted" style={{ fontSize: 13 }}>
        {body.length.toLocaleString()} тэмдэгт · Хуульчаар хянуулсан эцсийн текстийг нийтэлнэ үү
        {unchanged && ' · Идэвхтэй хувилбараас өөрчлөлтгүй байна'}
      </p>
      {error && <p className="error">{error}</p>}
      <div style={{ display: 'flex', gap: 10 }}>
        <button className="primary" disabled={busy || unchanged || body.trim().length < 50 || title.trim().length < 3} onClick={publish}>
          {busy ? 'Нийтэлж байна...' : `v${(base?.version ?? 0) + 1} нийтлэх`}
        </button>
        <button onClick={onCancel} disabled={busy}>Болих</button>
      </div>
    </div>
  );
}
