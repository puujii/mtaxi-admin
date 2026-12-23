import { useEffect, useState } from 'react';
import { ApiError, api } from '../api/client';
import { useAsync } from '../api/hooks';
import type { Audience, Campaign } from '../api/types';
import { AsyncState } from '../components/ui';
import { dt, roleLabel, segmentLabel } from '../components/format';

/**
 * «Дарахад нээгдэх дэлгэц» — хэрэглэгч мэдэгдэл (push эсвэл аппын хайрцгийн мөр) дээр дарахад очих газар.
 * Түлхүүрүүд аппуудын `notification_targets.dart`-тай гар нийлсэн (зорчигч: features/menu, жолооч:
 * features/notifications). Апп танихгүй түлхүүрийг үл тоож бүтэн бичвэрийг харуулна.
 */
const TARGETS: { key: string; label: string; role: 'PASSENGER' | 'DRIVER' | 'BOTH' }[] = [
  { key: 'history', label: 'Аяллын түүх', role: 'BOTH' },
  { key: 'promotions', label: 'Урамшуулал, код', role: 'PASSENGER' },
  { key: 'scheduled', label: 'Товлосон аялал', role: 'PASSENGER' },
  { key: 'help', label: 'Тусламж', role: 'PASSENGER' },
  { key: 'quests', label: 'Урамшуулал', role: 'DRIVER' },
  { key: 'rewards', label: 'Зэрэглэл', role: 'DRIVER' },
  { key: 'wallet', label: 'Хэтэвч', role: 'DRIVER' },
  { key: 'earnings', label: 'Орлого', role: 'DRIVER' },
  { key: 'documents', label: 'Баримт бичиг', role: 'DRIVER' },
  { key: 'vehicles', label: 'Миний машин', role: 'DRIVER' },
];

const targetLabel = (key?: string) => TARGETS.find((t) => t.key === key)?.label;

/** Мэдэгдлийн кампанит ажил — сонгосон хүрээнд push илгээх; аппын мэдэгдлийн хайрцагт ч үлдэнэ */
export default function NotificationsPage() {
  const history = useAsync(() => api.get<{ items: Campaign[] }>('/admin/notifications'), []);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<Audience>({ role: 'ALL', segment: 'ALL' });
  const [target, setTarget] = useState('');
  // Сонгосон хүрээний апп(ууд)-д байгаа дэлгэцүүд л: «бүгд» үед хоёр аппад хоёуланд нь байдаг нь
  const targets = TARGETS.filter((t) => t.role === 'BOTH' || t.role === audience.role);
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
      const r = await api.post<{ devices: number; sent: number; failed: number; skipped?: boolean }>('/admin/notifications', {
        title: title.trim(), body: body.trim(), audience,
        ...(target ? { data: { target } } : {}),
      });
      setResult(r.skipped
        ? `Аппын мэдэгдлийн хайрцагт орлоо. Push илгээгдээгүй — Firebase тохируулаагүй (${r.devices} төхөөрөмж).`
        : `Аппын мэдэгдлийн хайрцагт орлоо. Push илгээсэн: ${r.sent}, амжилтгүй: ${r.failed} (${r.devices} төхөөрөмж)`);
      setTitle(''); setBody(''); setTarget('');
      void history.reload();
    } catch (e) { setError(e instanceof ApiError ? e.message : 'Илгээж чадсангүй'); } finally { setSending(false); }
  };

  return (
    <>
      <h1 className="page-title">Мэдэгдэл илгээх</h1>
      <p className="page-sub">Урамшуулал, цаг үеийн мэдээллийг сонгосон хүрээнд push мэдэгдлээр илгээнэ. Мэдэгдэл зөвшөөрөөгүй хэрэглэгч ч аппын «Мэдэгдэл» хэсгээс уншина.</p>

      <div className="dash-grid">
        <div className="card">
          <div className="form">
            <label>Гарчиг<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="Ж: Амралтын өдрийн 20% хөнгөлөлт" /></label>
            <label>Текст<textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} maxLength={500} placeholder="Мэдэгдлийн агуулга..." /></label>
            <div className="kv-grid">
              <label>Хэнд
                <select value={audience.role} onChange={(e) => {
                  const role = e.target.value as Audience['role'];
                  setAudience({ ...audience, role });
                  // Шинэ хүрээний аппад байхгүй дэлгэц сонгоотой үлдэхгүй
                  if (!TARGETS.some((t) => t.key === target && (t.role === 'BOTH' || t.role === role))) setTarget('');
                }}>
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
            <label>Дарахад нээгдэх дэлгэц
              <select value={target} onChange={(e) => setTarget(e.target.value)}>
                <option value="">Байхгүй — зөвхөн бичвэр</option>
                {targets.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
              </select>
            </label>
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
                      <td>
                        <strong>{c.title}</strong>
                        <div className="muted ellipsis" style={{ maxWidth: 260 }} title={c.body}>{c.body}</div>
                        {targetLabel(c.data?.target) && <div className="muted" style={{ fontSize: 12 }}>→ {targetLabel(c.data?.target)}</div>}
                      </td>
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
