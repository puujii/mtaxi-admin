import { useEffect, useState } from 'react';
import { ApiError, api } from '../api/client';
import { useAsync } from '../api/hooks';
import type { Audience, Campaign } from '../api/types';
import { AsyncState } from '../components/ui';
import { dt, roleLabel, segmentLabel } from '../components/format';

/** Мэдэгдлийн кампанит ажил — сонгосон хүрээнд push илгээх */
export default function NotificationsPage() {
  const history = useAsync(() => api.get<{ items: Campaign[] }>('/admin/notifications'), []);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<Audience>({ role: 'ALL', segment: 'ALL' });
  const [preview, setPreview] = useState<{ users: number; devices: number } | null>(null);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api.post<{ users: number; devices: number }>('/admin/notifications/preview', { audience }).then((p) => alive && setPreview(p)).catch(() => {});
    return () => { alive = false; };
  }, [audience]);

  const send = async () => {
    if (!window.confirm(`${preview?.users ?? '?'} хэрэглэгчийн ${preview?.devices ?? '?'} төхөөрөмж рүү илгээх үү?`)) return;
    setSending(true); setError(null); setResult(null);
    try {
      const r = await api.post<{ devices: number; sent: number; failed: number; skipped?: boolean }>('/admin/notifications', { title: title.trim(), body: body.trim(), audience });
      setResult(r.skipped ? `Firebase тохируулаагүй тул илгээгдээгүй (${r.devices} төхөөрөмж). Захиалагч Firebase төслөө өгсний дараа ажиллана.` : `Илгээсэн: ${r.sent}, амжилтгүй: ${r.failed} (${r.devices} төхөөрөмж)`);
      setTitle(''); setBody('');
      void history.reload();
    } catch (e) { setError(e instanceof ApiError ? e.message : 'Илгээж чадсангүй'); } finally { setSending(false); }
  };

  return (
    <>
      <h1 className="page-title">Мэдэгдэл илгээх</h1>
      <p className="page-sub">Урамшуулал, цаг үеийн мэдээллийг сонгосон хүрээнд push мэдэгдлээр илгээнэ</p>

      <div className="dash-grid">
        <div className="card">
          <div className="form">
            <label>Гарчиг<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="Ж: Амралтын өдрийн 20% хөнгөлөлт" /></label>
            <label>Текст<textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} maxLength={500} placeholder="Мэдэгдлийн агуулга..." /></label>
            <div className="kv-grid">
              <label>Хэнд
                <select value={audience.role} onChange={(e) => setAudience({ ...audience, role: e.target.value as Audience['role'] })}>
                  <option value="ALL">Бүх хэрэглэгч, жолооч</option>
                  <option value="PASSENGER">Зөвхөн зорчигч</option>
                  <option value="DRIVER">Зөвхөн жолооч</option>
                </select>
              </label>
              <label>Сегмент
                <select value={audience.segment} onChange={(e) => setAudience({ ...audience, segment: e.target.value as Audience['segment'] })}>
                  {Object.entries(segmentLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </label>
            </div>
            <div className="meta">Хүрээ: {preview ? `${preview.users} хэрэглэгч · ${preview.devices} төхөөрөмж (мэдэгдэл зөвшөөрсөн)` : '...'}</div>
            {error && <div className="state error" style={{ padding: 8 }}>{error}</div>}
            {result && <div className="panel" style={{ marginBottom: 0 }}>{result}</div>}
            <button className="primary" disabled={sending || !title.trim() || !body.trim() || !preview?.users} onClick={() => void send()}>
              {sending ? 'Илгээж байна...' : 'Илгээх'}
            </button>
          </div>
        </div>

        <div>
          <h2 className="page-title" style={{ fontSize: 18, marginBottom: 12 }}>Илгээсэн түүх</h2>
          <AsyncState loading={history.loading} error={history.error} empty={history.data?.items.length === 0} emptyText="Илгээсэн мэдэгдэл байхгүй">
            <div className="table-wrap">
              <table>
                <thead><tr><th>Огноо</th><th>Гарчиг</th><th>Хүрээ</th><th className="num">Хүлээн авагч</th><th className="num">Илгээсэн</th></tr></thead>
                <tbody>
                  {history.data?.items.map((c) => (
                    <tr key={c.id}>
                      <td className="nowrap muted">{dt(c.createdAt)}</td>
                      <td><strong>{c.title}</strong><div className="muted ellipsis" style={{ maxWidth: 260 }} title={c.body}>{c.body}</div></td>
                      <td className="nowrap muted">{c.audience.userIds?.length ? `${c.audience.userIds.length} сонгосон` : `${c.audience.role === 'ALL' ? 'Бүгд' : roleLabel[c.audience.role]} · ${segmentLabel[c.audience.segment]}`}</td>
                      <td className="num">{c.recipients}</td>
                      <td className="num">{c.sent}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </AsyncState>
        </div>
      </div>
    </>
  );
}
