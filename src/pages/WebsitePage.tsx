import { useEffect, useState } from 'react';
import { ApiError, api } from '../api/client';
import { useAsync } from '../api/hooks';
import type { SiteSettings, WebBooking, WebFleet, WebsiteLead } from '../api/types';
import { AsyncState } from '../components/ui';
import { dt, mnt, phone } from '../components/format';

/**
 * Танилцуулга вэбсайт (moriflex.mn): нүүрийн текст, дэлгүүрийн холбоос, холбоо барих,
 * жишээ үнэ — хадгалмагц сайт 1 минутын дотор шинэчлэгдэнэ. Доод хэсэгт сайтаас ирсэн хүсэлтүүд.
 * Нөхцөл, нууцлал, асуулт, "Тухай" текстийг "Контент" хуудаснаас засна — сайт тэндээс авдаг.
 */
export default function WebsitePage() {
  const settings = useAsync(() => api.get<{ settings: SiteSettings }>('/admin/site/settings'), []);
  return (
    <>
      <h1 className="page-title">Вэбсайт</h1>
      <p className="page-sub">moriflex.mn-ийн агуулга ба сайтаас ирсэн хүсэлт · Нөхцөл, нууцлал, асуултыг "Контент" хуудаснаас засна</p>

      <AsyncState loading={settings.loading} error={settings.error}>
        {settings.data && <SettingsEditor initial={settings.data.settings} onSaved={() => void settings.reload()} />}
      </AsyncState>

      <Bookings />
      <Fleet />
      <Leads />
    </>
  );
}

/* ---------------- Тохиргоо ---------------- */

type Section = keyof SiteSettings;
const SECTIONS: Array<{ key: Section; label: string; hint: string; fields: Array<{ name: string; label: string; kind?: 'text' | 'textarea' | 'number' | 'toggle'; placeholder?: string }> }> = [
  { key: 'hero', label: 'Нүүрийн текст', hint: 'Сайт нээгдэхэд хамгийн түрүүнд харагдах гарчиг', fields: [
    { name: 'tag', label: 'Дээд шошго' },
    { name: 'title', label: 'Гарчиг' },
    { name: 'lead', label: 'Тайлбар', kind: 'textarea' },
  ] },
  { key: 'stores', label: 'Апп татах холбоос', hint: 'Хоосон бол товч "Тун удахгүй" гэж харагдана', fields: [
    { name: 'passengerIos', label: 'Зорчигч — App Store', placeholder: 'https://apps.apple.com/...' },
    { name: 'passengerAndroid', label: 'Зорчигч — Google Play', placeholder: 'https://play.google.com/store/apps/details?id=mn.moriflex.passenger' },
    { name: 'driverIos', label: 'Жолооч — App Store' },
    { name: 'driverAndroid', label: 'Жолооч — Google Play' },
  ] },
  { key: 'contact', label: 'Холбоо барих', hint: 'Сайтын хөл, тусламжийн хуудсанд харагдана', fields: [
    { name: 'phone', label: 'Утас', placeholder: '7000-0000' },
    { name: 'email', label: 'И-мэйл' },
    { name: 'address', label: 'Хаяг' },
    { name: 'facebook', label: 'Facebook холбоос' },
    { name: 'instagram', label: 'Instagram холбоос' },
  ] },
  { key: 'prices', label: 'Жишээ үнэ', hint: 'Нүүр ба ангиллын хэсэгт харагдах жишээ. Тариф өөрчлөгдвөл эндээс засна', fields: [
    { name: 'distanceKm', label: 'Жишээ зай (км)', kind: 'number' },
    { name: 'durationMin', label: 'Жишээ хугацаа (мин)', kind: 'number' },
    { name: 'economy', label: 'Даага (₮)', kind: 'number' },
    { name: 'comfort', label: 'Хязаалан (₮)', kind: 'number' },
    { name: 'van', label: 'Их морь - XL (₮)', kind: 'number' },
  ] },
  { key: 'announcement', label: 'Зарлал', hint: 'Сайтын дээд талд гарах туузан мэдэгдэл (урамшуулал, засвар)', fields: [
    { name: 'enabled', label: 'Харуулах', kind: 'toggle' },
    { name: 'text', label: 'Текст' },
  ] },
  { key: 'leads', label: 'Хүсэлт хүлээн авах', hint: 'Унтраавал сайт дээрх бүртгүүлэх маягт түр хаагдана', fields: [
    { name: 'enabled', label: 'Маягт нээлттэй', kind: 'toggle' },
  ] },
];

function SettingsEditor({ initial, onSaved }: { initial: SiteSettings; onSaved: () => void }) {
  const [active, setActive] = useState<Section>('hero');
  const section = SECTIONS.find((s) => s.key === active)!;
  const [form, setForm] = useState<Record<string, string | number | boolean>>({ ...(initial[active] as Record<string, string | number | boolean>) });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => { setForm({ ...(initial[active] as Record<string, string | number | boolean>) }); setMsg(null); }, [active, initial]);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial[active]);

  const save = async () => {
    setSaving(true); setMsg(null);
    try {
      await api.put(`/admin/site/settings/${active}`, form);
      setMsg({ ok: true, text: 'Хадгаллаа. Сайт дээр 1 минутын дотор шинэчлэгдэнэ.' });
      onSaved();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof ApiError ? e.message : 'Хадгалж чадсангүй' });
    } finally { setSaving(false); }
  };

  return (
    <div className="dash-grid">
      <div className="panel">
        <div className="tabs" style={{ display: 'flex', flexWrap: 'wrap', marginBottom: 16 }}>
          {SECTIONS.map((s) => <button key={s.key} className={active === s.key ? 'active' : ''} onClick={() => setActive(s.key)}>{s.label}</button>)}
        </div>
        <p className="muted" style={{ marginTop: 0 }}>{section.hint}</p>
        <div style={{ display: 'grid', gap: 14 }}>
          {section.fields.map((f) => (
            <label key={f.name}>
              <span className="field-label">{f.label}</span>
              {f.kind === 'textarea' ? (
                <textarea rows={4} value={String(form[f.name] ?? '')} onChange={(e) => setForm({ ...form, [f.name]: e.target.value })} style={{ width: '100%' }} />
              ) : f.kind === 'toggle' ? (
                <span className="row"><input type="checkbox" checked={Boolean(form[f.name])} onChange={(e) => setForm({ ...form, [f.name]: e.target.checked })} style={{ width: 'auto' }} /> {form[f.name] ? 'Тийм' : 'Үгүй'}</span>
              ) : f.kind === 'number' ? (
                <input type="number" value={Number(form[f.name] ?? 0)} onChange={(e) => setForm({ ...form, [f.name]: Number(e.target.value) })} style={{ width: '100%' }} />
              ) : (
                <input value={String(form[f.name] ?? '')} placeholder={f.placeholder} onChange={(e) => setForm({ ...form, [f.name]: e.target.value })} style={{ width: '100%' }} />
              )}
            </label>
          ))}
        </div>
        <div className="row" style={{ marginTop: 16 }}>
          <button className="primary" disabled={!dirty || saving} onClick={() => void save()}>{saving ? 'Хадгалж байна…' : 'Хадгалах'}</button>
          {dirty && <button disabled={saving} onClick={() => setForm({ ...(initial[active] as Record<string, string | number | boolean>) })}>Буцаах</button>}
          {msg && <span className={msg.ok ? 'pos' : 'neg'} style={{ fontSize: 13 }}>{msg.text}</span>}
        </div>
      </div>
      <div className="panel">
        <div className="field-label">Сайт хаанаас юу авдаг вэ</div>
        <ul className="muted" style={{ paddingLeft: 18, margin: 0, lineHeight: 1.7 }}>
          <li><strong>Энэ хуудас</strong>: нүүрийн текст, апп татах холбоос, холбоо барих, жишээ үнэ, зарлал.</li>
          <li><strong>Контент хуудас</strong>: Үйлчилгээний нөхцөл, Нууцлалын бодлого, Түгээмэл асуулт, Бидний тухай — апп болон сайт нэг эх сурвалжтай.</li>
          <li>Хадгалсан өөрчлөлт сайт дээр <strong>1 минутын дотор</strong> гарна.</li>
          <li>Сайтаас ирсэн хүсэлтэд доорх жагсаалтаас утсаар холбогдож, төлөвийг нь солино.</li>
        </ul>
      </div>
    </div>
  );
}

/* ---------------- Хүсэлт ---------------- */

const LEAD_TYPE: Record<string, string> = { DRIVER: 'Жолооч болох', PARTNER: 'Хамтран ажиллах', PASSENGER: 'Зорчигч', OTHER: 'Бусад' };
const LEAD_STATUS: Record<string, string> = { NEW: 'Шинэ', CONTACTED: 'Холбогдсон', CLOSED: 'Хаасан' };

function Leads() {
  const [status, setStatus] = useState<'NEW' | 'CONTACTED' | 'CLOSED' | ''>('NEW');
  const [page, setPage] = useState(1);
  useEffect(() => { setPage(1); }, [status]);
  const list = useAsync(() => api.get<{ items: WebsiteLead[]; total: number; newCount: number; pageSize: number }>('/admin/site/leads', { status: status || undefined, page }), [status, page]);

  const update = async (id: string, patch: Partial<Pick<WebsiteLead, 'status' | 'note'>>) => {
    await api.patch(`/admin/site/leads/${id}`, patch);
    void list.reload();
  };

  return (
    <>
      <h2 style={{ fontSize: 18, margin: '8px 0 4px' }}>Сайтаас ирсэн хүсэлт {list.data?.newCount ? <span className="nav-count">{list.data.newCount}</span> : null}</h2>
      <p className="page-sub">"Жолоочоор бүртгүүлэх" болон холбоо барих маягтаар ирсэн хүсэлтүүд{list.data ? ` · ${list.data.total}` : ''}</p>
      <div className="toolbar">
        <div className="tabs">
          {([['NEW', 'Шинэ'], ['CONTACTED', 'Холбогдсон'], ['CLOSED', 'Хаасан'], ['', 'Бүгд']] as const).map(([v, label]) => (
            <button key={v} className={status === v ? 'active' : ''} onClick={() => setStatus(v)}>{label}</button>
          ))}
        </div>
        <div className="spacer" />
        <button onClick={() => void list.reload()}>Шинэчлэх</button>
      </div>
      <AsyncState loading={list.loading} error={list.error} empty={list.data?.items.length === 0} emptyText="Хүсэлт байхгүй">
        <div className="panel" style={{ padding: 0, overflow: 'hidden' }}>
          <table>
            <thead><tr><th>Огноо</th><th>Төрөл</th><th>Нэр</th><th>Утас</th><th>Мессеж</th><th>Төлөв</th><th>Тэмдэглэл</th></tr></thead>
            <tbody>
              {list.data?.items.map((l) => (
                <tr key={l.id}>
                  <td className="nowrap muted">{dt(l.createdAt)}</td>
                  <td>{LEAD_TYPE[l.type] ?? l.type}</td>
                  <td>{l.name}</td>
                  <td className="nowrap"><a href={`tel:${l.phone}`}>{phone(l.phone)}</a></td>
                  <td style={{ maxWidth: 320, whiteSpace: 'pre-wrap' }}>{l.message || <span className="muted">—</span>}</td>
                  <td>
                    <select value={l.status} onChange={(e) => void update(l.id, { status: e.target.value as WebsiteLead['status'] })}>
                      {Object.entries(LEAD_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </td>
                  <td><NoteCell value={l.note ?? ''} onSave={(note) => update(l.id, { note })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {list.data && list.data.total > list.data.pageSize && (
          <div className="row" style={{ marginTop: 12 }}>
            <button disabled={page <= 1} onClick={() => setPage(page - 1)}>← Өмнөх</button>
            <span className="muted">{page} / {Math.ceil(list.data.total / list.data.pageSize)}</span>
            <button disabled={page * list.data.pageSize >= list.data.total} onClick={() => setPage(page + 1)}>Дараах →</button>
          </div>
        )}
      </AsyncState>
    </>
  );
}

function NoteCell({ value, onSave }: { value: string; onSave: (v: string) => Promise<void> }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return (
    <span className="row">
      <input value={v} placeholder="Тэмдэглэл" onChange={(e) => setV(e.target.value)} style={{ width: 160 }} />
      {v !== value && <button className="sm" onClick={() => void onSave(v)}>OK</button>}
    </span>
  );
}

/* ---------------- Premium захиалга ---------------- */

const BOOKING_STATUS: Record<string, string> = { NEW: 'Шинэ', CONFIRMED: 'Баталгаажсан', ASSIGNED: 'Жолооч хуваарилсан', DONE: 'Дууссан', CANCELLED: 'Цуцалсан' };

function Bookings() {
  const [status, setStatus] = useState<WebBooking['status'] | ''>('NEW');
  const [page, setPage] = useState(1);
  useEffect(() => { setPage(1); }, [status]);
  const list = useAsync(() => api.get<{ items: WebBooking[]; total: number; newCount: number; pageSize: number }>('/admin/site/bookings', { status: status || undefined, page }), [status, page]);
  const update = async (id: string, patch: Partial<Pick<WebBooking, 'status' | 'adminNote'>>) => { await api.patch(`/admin/site/bookings/${id}`, patch); void list.reload(); };

  return (
    <>
      <h2 style={{ fontSize: 18, margin: '24px 0 4px' }}>Premium захиалга {list.data?.newCount ? <span className="nav-count">{list.data.newCount}</span> : null}</h2>
      <p className="page-sub">Сайтын "Premium захиалга" маягтаар ирсэн. Утсаар холбогдож үнэ, цагийг баталгаажуулаад жолооч хуваарилна{list.data ? ` · ${list.data.total}` : ''}</p>
      <div className="toolbar">
        <div className="tabs">
          {([['NEW', 'Шинэ'], ['CONFIRMED', 'Баталгаажсан'], ['ASSIGNED', 'Хуваарилсан'], ['DONE', 'Дууссан'], ['', 'Бүгд']] as const).map(([v, label]) => (
            <button key={v} className={status === v ? 'active' : ''} onClick={() => setStatus(v)}>{label}</button>
          ))}
        </div>
        <div className="spacer" />
        <button onClick={() => void list.reload()}>Шинэчлэх</button>
      </div>
      <AsyncState loading={list.loading} error={list.error} empty={list.data?.items.length === 0} emptyText="Захиалга байхгүй">
        <div className="panel" style={{ padding: 0, overflow: 'auto' }}>
          <table>
            <thead><tr><th>Код</th><th>Хэзээ</th><th>Ангилал</th><th>Маршрут</th><th>Захиалагч</th><th>Үнэ (доод)</th><th>Төлөв</th><th>Операторын тэмдэглэл</th></tr></thead>
            <tbody>
              {list.data?.items.map((b) => (
                <tr key={b.id}>
                  <td className="nowrap"><b>{b.code}</b><div className="meta">{dt(b.createdAt)}</div></td>
                  <td className="nowrap">{b.scheduledAt ? dt(b.scheduledAt) : <span className="warn-text">Аль болох хурдан</span>}</td>
                  <td>{b.fleet?.name ?? <span className="muted">—</span>}<div className="meta">{b.passengers} зорчигч</div></td>
                  <td style={{ minWidth: 220 }}><div>📍 {b.pickup}</div><div>🏁 {b.dropoff}</div>{b.note && <div className="meta" style={{ whiteSpace: 'pre-wrap' }}>{b.note}</div>}</td>
                  <td className="nowrap">{b.name}<div><a href={`tel:${b.phone}`}>{phone(b.phone)}</a></div></td>
                  <td className="nowrap">{b.quotedFrom != null ? `${mnt(b.quotedFrom)}-с` : '—'}</td>
                  <td>
                    <select value={b.status} onChange={(e) => void update(b.id, { status: e.target.value as WebBooking['status'] })}>
                      {Object.entries(BOOKING_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </td>
                  <td><NoteCell value={b.adminNote ?? ''} onSave={(adminNote) => update(b.id, { adminNote })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {list.data && list.data.total > list.data.pageSize && (
          <div className="row" style={{ marginTop: 12 }}>
            <button disabled={page <= 1} onClick={() => setPage(page - 1)}>← Өмнөх</button>
            <span className="muted">{page} / {Math.ceil(list.data.total / list.data.pageSize)}</span>
            <button disabled={page * list.data.pageSize >= list.data.total} onClick={() => setPage(page + 1)}>Дараах →</button>
          </div>
        )}
      </AsyncState>
    </>
  );
}

/* ---------------- Premium автопарк ---------------- */

const EMPTY_FLEET: Omit<WebFleet, 'id'> = { key: '', name: '', models: '', description: '', seats: 3, luggage: 2, baseFare: 0, perKm: 0, perMinute: 0, minimumFare: 0, hourlyRate: 0, airportFare: 0, imageUrl: null, sortOrder: 0, isActive: true };

function Fleet() {
  const list = useAsync(() => api.get<{ items: WebFleet[] }>('/admin/site/fleet'), []);
  const [editing, setEditing] = useState<Partial<WebFleet> | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const seed = async () => { setBusy(true); try { await api.post('/admin/site/fleet/seed-defaults'); void list.reload(); } finally { setBusy(false); } };
  const save = async () => {
    if (!editing) return;
    setBusy(true); setErr(null);
    try {
      const { id, ...body } = editing;
      if (id) await api.put(`/admin/site/fleet/${id}`, body); else await api.post('/admin/site/fleet', body);
      setEditing(null); void list.reload();
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Хадгалж чадсангүй'); } finally { setBusy(false); }
  };
  const remove = async (f: WebFleet) => {
    if (!window.confirm(`"${f.name}" ангиллыг устгах уу? Өмнөх захиалгууд хадгалагдана.`)) return;
    await api.delete(`/admin/site/fleet/${f.id}`); void list.reload();
  };
  const set = (k: keyof WebFleet, v: unknown) => setEditing((e) => ({ ...(e ?? {}), [k]: v }));

  return (
    <>
      <h2 style={{ fontSize: 18, margin: '24px 0 4px' }}>Premium автопарк</h2>
      <p className="page-sub">Сайтад харагдах luxury ангилал (багаас том руу). Санд нэг ч мөр байхгүй бол сайт жишээ жагсаалтыг харуулна — "Жишээ автопарк оруулах" дараад үнээ засна.</p>
      <div className="toolbar">
        <button className="primary" onClick={() => setEditing({ ...EMPTY_FLEET, sortOrder: (list.data?.items.length ?? 0) + 1 })}>+ Ангилал нэмэх</button>
        {list.data && list.data.items.length === 0 && <button disabled={busy} onClick={() => void seed()}>Жишээ автопарк оруулах</button>}
        <div className="spacer" />
        <button onClick={() => void list.reload()}>Шинэчлэх</button>
      </div>
      <AsyncState loading={list.loading} error={list.error} empty={list.data?.items.length === 0} emptyText="Санд автопарк алга — сайт жишээ жагсаалт харуулж байна">
        <div className="panel" style={{ padding: 0, overflow: 'auto' }}>
          <table>
            <thead><tr><th>#</th><th>Ангилал</th><th>Машин</th><th>Суудал / Ачаа</th><th>Суурь</th><th>Км</th><th>Мин</th><th>Доод</th><th>Цаг</th><th>Нисэх буудал</th><th>Идэвхтэй</th><th></th></tr></thead>
            <tbody>
              {list.data?.items.map((f) => (
                <tr key={f.id} style={{ opacity: f.isActive ? 1 : .5 }}>
                  <td>{f.sortOrder}</td>
                  <td><b>{f.name}</b><div className="meta">{f.key}</div></td>
                  <td style={{ maxWidth: 220 }}>{f.models}</td>
                  <td className="nowrap">{f.seats} / {f.luggage}</td>
                  <td className="nowrap">{mnt(f.baseFare)}</td><td className="nowrap">{mnt(f.perKm)}</td><td className="nowrap">{mnt(f.perMinute)}</td>
                  <td className="nowrap">{mnt(f.minimumFare)}</td><td className="nowrap">{mnt(f.hourlyRate)}</td><td className="nowrap">{mnt(f.airportFare)}</td>
                  <td>{f.isActive ? 'Тийм' : 'Үгүй'}</td>
                  <td className="nowrap"><button className="sm" onClick={() => setEditing(f)}>Засах</button> <button className="sm danger" onClick={() => void remove(f)}>Устгах</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </AsyncState>

      {editing && (
        <div className="panel" style={{ marginTop: 16 }}>
          <div className="field-label" style={{ fontSize: 15, color: 'var(--ink)' }}>{editing.id ? 'Ангилал засах' : 'Шинэ ангилал'}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 12 }}>
            {([
              ['key', 'Түлхүүр (латин, зураас)', 'text'], ['name', 'Нэр', 'text'], ['models', 'Жишээ машинууд', 'text'],
              ['seats', 'Суудал', 'number'], ['luggage', 'Чемодан', 'number'], ['sortOrder', 'Дараалал', 'number'],
              ['baseFare', 'Суурь үнэ ₮', 'number'], ['perKm', 'Км тутам ₮', 'number'], ['perMinute', 'Минут тутам ₮', 'number'],
              ['minimumFare', 'Доод үнэ ₮', 'number'], ['hourlyRate', 'Цагийн хөлс ₮', 'number'], ['airportFare', 'Нисэх буудал (тогтмол) ₮', 'number'],
            ] as const).map(([k, label, kind]) => (
              <label key={k}><span className="field-label">{label}</span>
                <input type={kind} value={String(editing[k] ?? '')} onChange={(e) => set(k, kind === 'number' ? Number(e.target.value) : e.target.value)} style={{ width: '100%' }} />
              </label>
            ))}
            <label style={{ gridColumn: '1 / -1' }}><span className="field-label">Тайлбар</span><textarea rows={2} value={editing.description ?? ''} onChange={(e) => set('description', e.target.value)} style={{ width: '100%' }} /></label>
            <label style={{ gridColumn: '1 / -1' }}><span className="field-label">Зургийн URL (заавал биш)</span><input value={editing.imageUrl ?? ''} onChange={(e) => set('imageUrl', e.target.value || null)} style={{ width: '100%' }} placeholder="https://..." /></label>
            <label className="row"><input type="checkbox" checked={editing.isActive ?? true} onChange={(e) => set('isActive', e.target.checked)} style={{ width: 'auto' }} /> Сайтад харуулах</label>
          </div>
          <div className="row" style={{ marginTop: 14 }}>
            <button className="primary" disabled={busy} onClick={() => void save()}>Хадгалах</button>
            <button disabled={busy} onClick={() => setEditing(null)}>Болих</button>
            {err && <span className="neg" style={{ fontSize: 13 }}>{err}</span>}
          </div>
        </div>
      )}
    </>
  );
}
