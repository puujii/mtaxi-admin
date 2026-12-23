import { useEffect, useState } from 'react';
import { ApiError, api } from '../api/client';
import { useAsync } from '../api/hooks';
import type { ContentItem } from '../api/types';
import { AsyncState } from '../components/ui';
import { dt } from '../components/format';

/** Апп дахь текст: Тухай, Холбоо барих, FAQ, Нөхцөл, Нууцлал, Аюулгүй байдал, Эхлэлийн дэлгэц */
export default function ContentPage() {
  const list = useAsync(() => api.get<{ items: ContentItem[] }>('/admin/content'), []);
  const [key, setKey] = useState('about');
  const item = list.data?.items.find((i) => i.key === key) ?? null;

  return (
    <>
      <h1 className="page-title">Контент</h1>
      <p className="page-sub">Апп дахь текстүүд — хадгалмагц хоёр аппд шууд шинэчлэгдэнэ (апп шинэчлэх шаардлагагүй)</p>

      <AsyncState loading={list.loading} error={list.error}>
        <div className="dash-grid">
          <div>
            <div className="tabs" style={{ display: 'flex', flexWrap: 'wrap', marginBottom: 16 }}>
              {list.data?.items.map((i) => (
                <button key={i.key} className={key === i.key ? 'active' : ''} onClick={() => setKey(i.key)}>{i.label}</button>
              ))}
            </div>
            {item && <Editor key={item.key} item={item} onSaved={() => void list.reload()} />}
          </div>
          <div className="panel">
            <div className="field-label">Заавар</div>
            <ul className="muted" style={{ paddingLeft: 18, margin: 0, lineHeight: 1.6 }}>
              <li><strong>Тусламж/FAQ</strong>: асуулт бүрийг мөрөнд, дараагийн мөрөнд хариуг бичнэ; хоосон мөрөөр тусгаарлана.</li>
              <li><strong>Үйлчилгээний нөхцөл, Нууцлал</strong>: хуульчаар хянуулсан эцсийн текст.</li>
              <li><strong>Эхлэлийн дэлгэц</strong>: гарчиг = уриа, текст = дэд уриа, зураг = сурталчилгааны зургийн URL (жишээ нь улирлын урамшуулал).</li>
              <li><strong>Нүүр дэлгэцийн сурталчилгаа</strong>: зорчигчийн аппын нүүрэнд карт болж харагдана — гарчиг (товч), текст (1–2 өгүүлбэр), зураг (заавал биш). Хадгалаагүй үед карт гарахгүй; түр нуух бол гарчигт «-» бичнэ.</li>
              <li><strong>Холбоо барих</strong>: утас, и-мэйл, хаяг — апп дээр дарахад залгах/бичих боломжтой.</li>
            </ul>
          </div>
        </div>
      </AsyncState>
    </>
  );
}

function Editor({ item, onSaved }: { item: ContentItem; onSaved: () => void }) {
  const [title, setTitle] = useState(item.title);
  const [body, setBody] = useState(item.body);
  const [imageUrl, setImageUrl] = useState(item.imageUrl ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);

  useEffect(() => { setTitle(item.title); setBody(item.body); setImageUrl(item.imageUrl ?? ''); }, [item]);
  const dirty = title !== item.title || body !== item.body || imageUrl !== (item.imageUrl ?? '');

  const save = async () => {
    setSaving(true); setError(null);
    try {
      await api.put(`/admin/content/${item.key}`, { title: title.trim(), body, imageUrl: imageUrl.trim() || null });
      setSavedAt(new Date().toISOString());
      onSaved();
    } catch (e) { setError(e instanceof ApiError ? e.message : 'Хадгалж чадсангүй'); } finally { setSaving(false); }
  };

  // Зурагтай контент: эхлэлийн дэлгэц, зорчигчийн нүүрний сурталчилгаа
  const hasImage = item.key === 'splash' || item.key === 'home_promo';

  return (
    <div className="card">
      <div className="form">
        <label>Гарчиг<input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label>Текст
          <textarea rows={hasImage ? 3 : 18} value={body} onChange={(e) => setBody(e.target.value)} style={{ lineHeight: 1.5 }} />
        </label>
        {hasImage && (
          <label>{item.key === 'splash' ? 'Сурталчилгааны зургийн URL (хоосон бол лого)' : 'Сурталчилгааны зургийн URL (хоосон бол өнгөт карт)'}
            <input value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://..." />
          </label>
        )}
        {imageUrl && <img src={imageUrl} alt="" style={{ maxWidth: 320, borderRadius: 10, border: '1px solid var(--line)' }} />}
        <div className="meta">{body.length.toLocaleString()} тэмдэгт · сүүлд {dt(savedAt ?? item.updatedAt)}</div>
        {error && <div className="state error" style={{ padding: 8 }}>{error}</div>}
        <div className="row">
          <button className="primary" disabled={!dirty || saving || title.trim().length === 0} onClick={() => void save()}>{saving ? 'Хадгалж байна...' : 'Хадгалах'}</button>
          {dirty && <button onClick={() => { setTitle(item.title); setBody(item.body); setImageUrl(item.imageUrl ?? ''); }}>Буцаах</button>}
        </div>
      </div>
    </div>
  );
}
