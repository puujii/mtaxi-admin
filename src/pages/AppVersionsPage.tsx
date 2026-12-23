import { useEffect, useState } from 'react';
import { ApiError, api } from '../api/client';
import { useAsync } from '../api/hooks';
import type { AppVersionRule } from '../api/types';
import { AsyncState } from '../components/ui';
import { dt } from '../components/format';

/**
 * Аппын хувилбарын шаардлага — хэрэглэгчийн утсан дээрх хуучин аппыг шинэчлүүлэх.
 *
 * Апп нээгдэх, сэрэх бүрдээ серверээс эндхийн тоог асууж өөрийн build дугаартай харьцуулна:
 * «Доод хувилбар»-аас хуучин бол апп түгжигдэж «Шинэчлэх» л үлдэнэ; «Сүүлийн хувилбар»-аас хуучин бол
 * хааж болдог сануулга гарна. Зөвхөн супер админ / «Админ хэрэглэгч» эрхтэй хүн засна — доод хувилбарыг
 * дэлгүүрт гараагүй тоогоор тавибал бүх хэрэглэгч шинэчлэх хувилбаргүйгээр түгжигдэнэ.
 */

const APP_LABEL: Record<AppVersionRule['app'], { name: string; who: string }> = {
  passenger: { name: 'Mori+', who: 'Зорчигчийн апп' },
  driver: { name: 'Mori+ driver', who: 'Жолоочийн апп' },
};
const PLATFORM_LABEL: Record<AppVersionRule['platform'], string> = { android: 'Android · Google Play', ios: 'iPhone · App Store' };

export default function AppVersionsPage() {
  const list = useAsync(() => api.get<{ items: AppVersionRule[] }>('/admin/app-versions'), []);
  const apps = ['passenger', 'driver'] as const;

  return (
    <>
      <h1 className="page-title">Аппын хувилбар</h1>
      <p className="page-sub">Хуучин хувилбартай хэрэглэгчдэд шинэчлэхийг сануулах эсвэл заавал шинэчлүүлэх — хадгалмагц хүчинтэй (апп дараагийн удаа нээгдэхэд)</p>

      <AsyncState loading={list.loading} error={list.error}>
        <div className="dash-grid">
          <div style={{ display: 'grid', gap: 20 }}>
            {apps.map((app) => (
              <div className="panel" key={app}>
                <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
                  <strong style={{ fontSize: 16 }}>{APP_LABEL[app].name}</strong>
                  <span className="muted">{APP_LABEL[app].who}</span>
                </div>
                <div className="appver-grid">
                  {list.data?.items.filter((i) => i.app === app).map((rule) => (
                    <RuleEditor key={`${rule.app}-${rule.platform}`} rule={rule} onSaved={() => void list.reload()} />
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="panel">
            <div className="field-label">Хэрхэн ажилладаг вэ</div>
            <ul className="muted" style={{ paddingLeft: 18, margin: 0, lineHeight: 1.7 }}>
              <li><strong>Хувилбарын дугаар</strong> = build дугаар: Play Console-ийн «5 (1.0.0)» гэдгийн <strong>5</strong> (App Store-д Build).</li>
              <li><strong>Сүүлийн хувилбар</strong>: үүнээс хуучин апптай хүнд «Шинэ хувилбар гарлаа» сануулга гарна. «Дараа» дарж хааж болно, 3 хоногийн дараа дахин сануулна.</li>
              <li><strong>Доод хувилбар</strong>: үүнээс хуучин апп <strong>түгжигдэнэ</strong> — «Шинэчлэх» товч л харагдана. Зөвхөн хуучин апп буруу ажиллах өөрчлөлт (төлбөр, үнэ, дуудлага) гарсан үед өсгөнө.</li>
              <li>Явж буй аялалтай хэрэглэгчийг түгжихгүй — аялал дуусмагц гарна.</li>
              <li><strong>0</strong> = шаардлагагүй, хэнд ч юу ч гарахгүй.</li>
              <li>Шинэ хувилбар дэлгүүрт нийтлэгдээд <strong>бүх хэрэглэгчид хүрсний дараа</strong> (Play-д хэдэн цаг, заримдаа өдөр) л тоог өсгөнө. Эрт өсгөвөл хэрэглэгч «Шинэчлэх» дарахад дэлгүүрт шинэ хувилбар харагдахгүй.</li>
              <li>Энэ шалгалт <strong>жолооч 1.0.0 (6)</strong>, <strong>зорчигч 1.0.0 (5)</strong>-аас эхлэн аппад орсон — түүнээс өмнөх хувилбарт сануулга гарахгүй.</li>
            </ul>
          </div>
        </div>
      </AsyncState>
    </>
  );
}

function RuleEditor({ rule, onSaved }: { rule: AppVersionRule; onSaved: () => void }) {
  const initial = {
    minBuild: String(rule.minBuild),
    latestBuild: String(rule.latestBuild),
    storeUrl: rule.customStoreUrl ?? '',
    message: rule.message ?? '',
  };
  const [form, setForm] = useState(initial);
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Хадгалсны дараа серверийн утгаар дахин эхлүүлнэ
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setForm(initial); setChecked(false); }, [rule.minBuild, rule.latestBuild, rule.customStoreUrl, rule.message]);

  const num = (s: string) => (/^\d{1,9}$/.test(s.trim()) ? Number(s.trim()) : NaN);
  const min = num(form.minBuild);
  const latest = num(form.latestBuild);
  const url = form.storeUrl.trim();
  const effectiveUrl = url || rule.defaultStoreUrl || '';

  const problem =
    Number.isNaN(min) || Number.isNaN(latest) ? 'Хувилбар нь 0 эсвэл эерэг бүхэл тоо байна'
      : min > latest ? 'Доод хувилбар сүүлийн хувилбараас их байж болохгүй'
        : url && !/^https:\/\/\S+$/.test(url) ? 'Холбоос https:// -ээр эхэлнэ'
          : (min > 0 || latest > 0) && !effectiveUrl ? 'Эхлээд дэлгүүрийн холбоосыг оруулна уу'
            : null;

  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  // Доод хувилбарыг өсгөх нь хэрэглэгчдийг түгжинэ — тусад нь баталгаажуулна
  const raisesMin = !Number.isNaN(min) && min > rule.minBuild;

  const save = async () => {
    setSaving(true); setMsg(null);
    try {
      await api.put(`/admin/app-versions/${rule.app}/${rule.platform}`, {
        minBuild: min, latestBuild: latest, storeUrl: url || null, message: form.message.trim() || null,
      });
      setMsg({ ok: true, text: 'Хадгаллаа' });
      onSaved();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof ApiError ? e.message : 'Хадгалж чадсангүй' });
    } finally { setSaving(false); }
  };

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm({ ...form, [k]: e.target.value }); setMsg(null); setChecked(false);
  };

  return (
    <div className={`appver-rule${dirty ? ' dirty' : ''}`}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <strong>{PLATFORM_LABEL[rule.platform]}</strong>
        <StatusBadge rule={rule} />
      </div>

      <div className="appver-nums">
        <label>
          <span className="field-label">Сүүлийн хувилбар</span>
          <input inputMode="numeric" value={form.latestBuild} onChange={set('latestBuild')} />
          <span className="meta">хуучин бол сануулна</span>
        </label>
        <label>
          <span className="field-label">Доод хувилбар</span>
          <input inputMode="numeric" value={form.minBuild} onChange={set('minBuild')} />
          <span className="meta">хуучин бол түгжинэ</span>
        </label>
      </div>

      <label>
        <span className="field-label">Дэлгүүрийн холбоос</span>
        <input value={form.storeUrl} onChange={set('storeUrl')} placeholder={rule.defaultStoreUrl ?? 'https://apps.apple.com/app/id…'} style={{ width: '100%' }} />
        <span className="meta">
          {rule.defaultStoreUrl ? 'Хоосон бол дээрх анхдагч хаяг' : 'App Store-д гарсны дараа оруулна — холбоосгүй бол шаардлага тавигдахгүй'}
        </span>
      </label>

      <label>
        <span className="field-label">Тайлбар (заавал биш)</span>
        <textarea rows={2} maxLength={300} value={form.message} onChange={set('message')} placeholder="Хоосон бол аппын анхдагч текст" style={{ width: '100%' }} />
      </label>

      {problem && dirty && <div className="neg" style={{ fontSize: 13 }}>{problem}</div>}

      {!problem && dirty && raisesMin && (
        <label className="appver-confirm">
          <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} style={{ width: 'auto' }} />
          <span>
            <strong>{min}</strong>-аас хуучин {APP_LABEL[rule.app].name} ({rule.platform === 'android' ? 'Android' : 'iPhone'}) апп <strong>түгжигдэнэ</strong>.
            Дэлгүүрт {min} ба түүнээс шинэ хувилбар нийтлэгдэж, татагдаж байгааг шалгасан.
          </span>
        </label>
      )}

      <div className="row">
        <button className="primary" disabled={!dirty || saving || Boolean(problem) || (raisesMin && !checked)} onClick={() => void save()}>
          {saving ? 'Хадгалж байна…' : 'Хадгалах'}
        </button>
        {dirty && <button disabled={saving} onClick={() => { setForm(initial); setMsg(null); setChecked(false); }}>Буцаах</button>}
        {msg && <span className={msg.ok ? 'pos' : 'neg'} style={{ fontSize: 13 }}>{msg.text}</span>}
      </div>
      <div className="meta">{rule.updatedAt ? `Сүүлд өөрчилсөн ${dt(rule.updatedAt)}` : 'Тохируулаагүй'}</div>
    </div>
  );
}

/** Одоо хүчинтэй байгаа (хадгалагдсан) төлөв */
function StatusBadge({ rule }: { rule: AppVersionRule }) {
  if (!rule.storeUrl || (rule.minBuild === 0 && rule.latestBuild === 0)) return <span className="badge gray">Шаардлагагүй</span>;
  if (rule.minBuild > 0) return <span className="badge red">{rule.minBuild}-аас хуучныг түгжинэ</span>;
  return <span className="badge amber">{rule.latestBuild}-аас хуучинд сануулна</span>;
}
