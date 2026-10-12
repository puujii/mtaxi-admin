import { useState } from 'react';
import { ApiError, api } from '../api/client';
import { useAsync } from '../api/hooks';
import type { SurgeZone, Tariff, TierRule } from '../api/types';
import { AsyncState, Badge } from '../components/ui';
import { mnt, tierLabel, vehicleClassLabel } from '../components/format';

export default function TariffsPage() {
  const tariffs = useAsync(() => api.get<{ items: Tariff[] }>('/admin/tariffs'), []);
  const surge = useAsync(() => api.get<{ items: SurgeZone[] }>('/admin/surge'), []);
  const [busy, setBusy] = useState<string | null>(null);

  const toggleZone = async (z: SurgeZone) => {
    setBusy(z.id);
    try {
      await api.patch(`/admin/surge/${z.id}`, { isActive: !z.isActive });
      await surge.reload();
    } finally {
      setBusy(null);
    }
  };

  const removeZone = async (z: SurgeZone) => {
    if (!window.confirm(`"${z.name}" бүсийг устгах уу?`)) return;
    setBusy(z.id);
    try {
      await api.delete(`/admin/surge/${z.id}`);
      await surge.reload();
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <h1 className="page-title">Тариф</h1>
      <p className="page-sub">Үнийн тохиргоо хадгалмагц шинэ дуудлагад шууд үйлчилнэ. Эцсийн дүн 100₮-руу дугуйлагдана.</p>

      <AsyncState loading={tariffs.loading} error={tariffs.error}>
        <div className="cards" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>
          {tariffs.data?.items.map((t) => (
            <TariffCard key={t.id} tariff={t} onSaved={() => void tariffs.reload()} />
          ))}
        </div>
      </AsyncState>

      <TiersSection />

      <h2 className="page-title" style={{ fontSize: 18, marginTop: 36, marginBottom: 4 }}>
        Эрэлт өндөр бүс (surge)
      </h2>
      <p className="page-sub">Бүсийн дотроос дуудсан аялалын үнэ коэффициентээр үржинэ. Хэд хэдэн бүс давхцвал хамгийн өндөр нь үйлчилнэ.</p>

      <SurgeForm onCreated={() => void surge.reload()} />

      <AsyncState
        loading={surge.loading}
        error={surge.error}
        empty={surge.data?.items.length === 0}
        emptyText="Бүс үүсгээгүй байна"
      >
        <div className="table-wrap" style={{ marginTop: 16 }}>
          <table>
            <thead>
              <tr>
                <th>Нэр</th>
                <th>Төв</th>
                <th>Радиус</th>
                <th>Коэффициент</th>
                <th>Төлөв</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {surge.data?.items.map((z) => (
                <tr key={z.id}>
                  <td><strong>{z.name}</strong></td>
                  <td className="nowrap">
                    <a className="link" target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${z.centerLat},${z.centerLng}`}>
                      {z.centerLat.toFixed(4)}, {z.centerLng.toFixed(4)} ↗
                    </a>
                  </td>
                  <td className="nowrap">{(z.radiusM / 1000).toFixed(1)} км</td>
                  <td><strong>×{z.multiplier.toFixed(1)}</strong></td>
                  <td>
                    {z.isActive ? <Badge status="APPROVED" label="Идэвхтэй" /> : <Badge status="NONE" label="Зогссон" />}
                  </td>
                  <td className="nowrap">
                    <div className="row">
                      <button className="sm" disabled={busy === z.id} onClick={() => void toggleZone(z)}>
                        {z.isActive ? 'Зогсоох' : 'Идэвхжүүлэх'}
                      </button>
                      <button className="danger sm" disabled={busy === z.id} onClick={() => void removeZone(z)}>Устгах</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </AsyncState>
    </>
  );
}

function TariffCard({ tariff, onSaved }: { tariff: Tariff; onSaved: () => void }) {
  const [form, setForm] = useState(tariff);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const KEYS = ['baseFare', 'perKm', 'perMinute', 'minimumFare', 'cancellationFee', 'freeCancelSec', 'freeWaitingMin', 'waitingPerMinute', 'driverCancelPenalty', 'commissionPercent'] as const;
  const dirty = KEYS.some((k) => form[k] !== tariff[k]);
  const invalid = KEYS.some((k) => !Number.isInteger(form[k]) || form[k] < 0);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.patch(`/admin/tariffs/${tariff.vehicleClass}`, Object.fromEntries(KEYS.map((k) => [k, form[k]])));
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Хадгалж чадсангүй');
    } finally {
      setSaving(false);
    }
  };

  const field = (label: string, key: (typeof KEYS)[number], hint?: string, unit = '₮', step = 100) => (
    <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
      <span style={{ flex: 1 }}>
        <span className="muted">{label}</span>
        {hint && <div className="meta">{hint}</div>}
      </span>
      <input
        type="number"
        min={0}
        step={step}
        style={{ width: 110, textAlign: 'right', borderColor: form[key] !== tariff[key] ? 'var(--brand)' : undefined }}
        value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: Number(e.target.value) })}
      />
      <span className="muted" style={{ width: 28 }}>{unit}</span>
    </label>
  );

  // Жишээ аялал: 5 км, 15 минут
  const sample = Math.max(form.minimumFare, form.baseFare + form.perKm * 5 + form.perMinute * 15);
  const airport = Math.max(form.minimumFare, form.baseFare + form.perKm * 18 + form.perMinute * 35);

  return (
    <div className="card">
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 16 }}>
        <strong style={{ fontSize: 17 }}>{vehicleClassLabel[tariff.vehicleClass] ?? tariff.name}</strong>
        <span className="muted">{tariff.vehicleClass}</span>
        {!tariff.isActive && <Badge status="SUSPENDED" label="Идэвхгүй" />}
      </div>

      {field('Суултын хураамж', 'baseFare')}
      {field('Километр тутам', 'perKm')}
      {field('Минут тутам', 'perMinute')}
      {field('Хамгийн бага үнэ', 'minimumFare')}
      {field('Шимтгэлийн хувь', 'commissionPercent', 'платформын авах хувь', '%', 1)}

      <div className="field-label" style={{ marginTop: 6 }}>Цуцлалт, хүлээлт</div>
      {field('Цуцлалтын хураамж', 'cancellationFee', 'зорчигч: ирсний дараа эсвэл үнэгүй хугацаанаас хойш')}
      {field('Үнэгүй цуцлах хугацаа', 'freeCancelSec', 'жолооч хүлээж авснаас хойш', 'сек', 30)}
      {field('Үнэгүй хүлээх', 'freeWaitingMin', 'жолооч ирснээс хойш', 'мин', 1)}
      {field('Хүлээлгийн төлбөр', 'waitingPerMinute', 'үнэгүй минутаас хэтэрсэн минут тутам')}
      {field('Жолоочийн торгууль', 'driverCancelPenalty', 'жолооч хүлээж аваад цуцалбал дэвтрээс')}

      <div className="panel" style={{ margin: '12px 0', padding: 12 }}>
        <table className="kv"><tbody>
          <tr><td>5 км · 15 мин (хотын дотор)</td><td className="num"><strong>{mnt(Math.round(sample / 100) * 100)}</strong></td></tr>
          <tr><td>18 км · 35 мин (нисэх буудал)</td><td className="num"><strong>{mnt(Math.round(airport / 100) * 100)}</strong></td></tr>
        </tbody></table>
      </div>

      {error && <div className="state error" style={{ padding: 8 }}>{error}</div>}

      <div className="row">
        <button className="primary" style={{ flex: 1 }} disabled={!dirty || invalid || saving} onClick={() => void save()}>
          {saving ? 'Хадгалж байна...' : 'Хадгалах'}
        </button>
        {dirty && <button onClick={() => setForm(tariff)}>Буцаах</button>}
      </div>
    </div>
  );
}

function SurgeForm({ onCreated }: { onCreated: () => void }) {
  const [name, setName] = useState('');
  const [lat, setLat] = useState('47.9184');
  const [lng, setLng] = useState('106.9177');
  const [radiusKm, setRadiusKm] = useState('2');
  const [multiplier, setMultiplier] = useState('1.5');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const valid =
    name.trim().length > 0 &&
    Math.abs(Number(lat)) <= 90 && Math.abs(Number(lng)) <= 180 &&
    Number(radiusKm) >= 0.1 && Number(radiusKm) <= 50 &&
    Number(multiplier) >= 1 && Number(multiplier) <= 5;

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.post('/admin/surge', {
        name: name.trim(),
        centerLat: Number(lat),
        centerLng: Number(lng),
        radiusM: Math.round(Number(radiusKm) * 1000),
        multiplier: Number(multiplier),
      });
      setName('');
      onCreated();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Бүс нэмж чадсангүй');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="panel">
      <div className="toolbar" style={{ marginBottom: 0 }}>
        <input placeholder="Бүсийн нэр (ж: Төв талбай)" value={name} onChange={(e) => setName(e.target.value)} style={{ width: 200 }} />
        <input placeholder="Өргөрөг" value={lat} onChange={(e) => setLat(e.target.value)} style={{ width: 110 }} title="Өргөрөг" />
        <input placeholder="Уртраг" value={lng} onChange={(e) => setLng(e.target.value)} style={{ width: 110 }} title="Уртраг" />
        <label className="row muted" style={{ gap: 6 }}>
          радиус
          <input type="number" min={0.1} max={50} step={0.5} value={radiusKm} onChange={(e) => setRadiusKm(e.target.value)} style={{ width: 80 }} />
          км
        </label>
        <label className="row muted" style={{ gap: 6 }}>
          коэф.
          <input type="number" min={1} max={5} step={0.1} value={multiplier} onChange={(e) => setMultiplier(e.target.value)} style={{ width: 80 }} />
        </label>
        <button className="primary" disabled={!valid || saving} onClick={() => void submit()}>
          {saving ? 'Нэмж байна...' : 'Бүс нэмэх'}
        </button>
      </div>
      <div className="meta" style={{ marginTop: 8 }}>
        Координатыг Google Maps дээр цэг дээр хулганы баруун товч дарж хуулж авна. Коэффициент 1.0–5.0.
      </div>
      {error && <div className="state error" style={{ padding: 8 }}>{error}</div>}
    </div>
  );
}

/** Жолоочийн зэрэглэл — шалгуур ба зэрэглэлийн шимтгэл; өдөр бүр автоматаар дахин тооцно */
function TiersSection() {
  const data = useAsync(() => api.get<{ rules: TierRule[]; counts: Record<string, number> }>('/admin/tiers'), []);
  const [busy, setBusy] = useState(false);

  const recalc = async () => {
    setBusy(true);
    try {
      const r = await api.post<{ updated: number }>('/admin/tiers/recalculate');
      alert(`Дахин тооцлоо — ${r.updated} жолоочийн зэрэглэл өөрчлөгдсөн`);
      await data.reload();
    } finally { setBusy(false); }
  };

  return (
    <>
      <h2 className="page-title" style={{ fontSize: 18, marginTop: 36, marginBottom: 4 }}>Жолоочийн зэрэглэл</h2>
      <p className="page-sub">Сүүлийн 30 хоногийн дууссан аялал, үнэлгээгээр өдөр бүр автоматаар. Зэрэглэлийн шимтгэл тарифынхыг давна; жолооч тус бүрийн хувь (жолоочийн дэлгэрэнгүйд) хамгийн давуу.</p>
      <AsyncState loading={data.loading} error={data.error}>
        <div className="cards" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' }}>
          {data.data?.rules.map((r) => <TierCard key={r.tier} rule={r} count={data.data?.counts[r.tier] ?? 0} onSaved={() => void data.reload()} />)}
        </div>
        <div style={{ marginTop: 12 }}><button className="sm" disabled={busy} onClick={() => void recalc()}>Одоо дахин тооцох</button></div>
      </AsyncState>
    </>
  );
}

function TierCard({ rule, count, onSaved }: { rule: TierRule; count: number; onSaved: () => void }) {
  const [form, setForm] = useState({ minTrips: rule.minTrips, minRating: rule.minRating, commissionPercent: rule.commissionPercent });
  const [saving, setSaving] = useState(false);
  const dirty = form.minTrips !== rule.minTrips || form.minRating !== rule.minRating || form.commissionPercent !== rule.commissionPercent;
  const save = async () => {
    setSaving(true);
    try { await api.put(`/admin/tiers/${rule.tier}`, form); onSaved(); } finally { setSaving(false); }
  };
  const row = (label: string, el: React.ReactNode) => (
    <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}><span className="muted" style={{ flex: 1 }}>{label}</span>{el}</label>
  );
  return (
    <div className="card">
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 14 }}>
        <strong style={{ fontSize: 17 }}>{tierLabel[rule.tier]}</strong>
        <span className="muted">{count} жолооч</span>
      </div>
      {row('Дууссан аялал (30 хоног) ≥', <input type="number" min={0} style={{ width: 90, textAlign: 'right' }} value={form.minTrips} onChange={(e) => setForm({ ...form, minTrips: Number(e.target.value) })} />)}
      {row('Үнэлгээ ≥', <input type="number" min={0} max={5} step={0.05} style={{ width: 90, textAlign: 'right' }} value={form.minRating} onChange={(e) => setForm({ ...form, minRating: Number(e.target.value) })} />)}
      {row('Шимтгэлийн хувь (хоосон = тарифынх)', <input type="number" min={0} max={50} style={{ width: 90, textAlign: 'right' }} value={form.commissionPercent ?? ''} onChange={(e) => setForm({ ...form, commissionPercent: e.target.value === '' ? null : Number(e.target.value) })} />)}
      <button className="primary" style={{ width: '100%' }} disabled={!dirty || saving} onClick={() => void save()}>{saving ? 'Хадгалж байна...' : 'Хадгалах'}</button>
    </div>
  );
}
