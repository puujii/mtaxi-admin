import { useState } from 'react';
import { api } from '../api/client';
import { useAsync } from '../api/hooks';
import type { SurgeZone, Tariff } from '../api/types';
import { AsyncState } from '../components/ui';
import { mnt, vehicleClassLabel } from '../components/format';

export default function TariffsPage() {
  const tariffs = useAsync(() => api.get<{ items: Tariff[] }>('/admin/tariffs'), []);
  const surge = useAsync(() => api.get<{ items: SurgeZone[] }>('/admin/surge'), []);

  return (
    <>
      <h1 className="page-title">Тариф</h1>
      <p className="page-sub">Үнийн тохиргоо шууд идэвхэнд орно</p>

      <AsyncState loading={tariffs.loading} error={tariffs.error}>
        <div className="cards" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' }}>
          {tariffs.data?.items.map((t) => (
            <TariffCard key={t.id} tariff={t} onSaved={() => void tariffs.reload()} />
          ))}
        </div>
      </AsyncState>

      <h2 className="page-title" style={{ fontSize: 18, marginTop: 36, marginBottom: 4 }}>
        Эрэлт өндөр бүс (surge)
      </h2>
      <p className="page-sub">Бүсэд орсон дуудлагын үнэ коэффициентээр нэмэгдэнэ</p>

      <SurgeForm onCreated={() => void surge.reload()} />

      <AsyncState
        loading={surge.loading}
        error={surge.error}
        empty={surge.data?.items.length === 0}
        emptyText="Идэвхтэй бүс алга"
      >
        <div className="table-wrap" style={{ marginTop: 16 }}>
          <table>
            <thead>
              <tr>
                <th>Нэр</th>
                <th>Төв</th>
                <th>Радиус</th>
                <th>Коэффициент</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {surge.data?.items.map((z) => (
                <tr key={z.id}>
                  <td><strong>{z.name}</strong></td>
                  <td className="muted nowrap">{z.centerLat.toFixed(4)}, {z.centerLng.toFixed(4)}</td>
                  <td className="nowrap">{(z.radiusM / 1000).toFixed(1)} км</td>
                  <td><strong>×{z.multiplier.toFixed(1)}</strong></td>
                  <td>
                    <button
                      className="danger sm"
                      onClick={async () => {
                        await api.delete(`/admin/surge/${z.id}`);
                        await surge.reload();
                      }}
                    >
                      Устгах
                    </button>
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

  const dirty =
    form.baseFare !== tariff.baseFare ||
    form.perKm !== tariff.perKm ||
    form.perMinute !== tariff.perMinute ||
    form.minimumFare !== tariff.minimumFare ||
    form.cancellationFee !== tariff.cancellationFee;

  const save = async () => {
    setSaving(true);
    try {
      await api.patch(`/admin/tariffs/${tariff.vehicleClass}`, {
        baseFare: form.baseFare,
        perKm: form.perKm,
        perMinute: form.perMinute,
        minimumFare: form.minimumFare,
        cancellationFee: form.cancellationFee,
      });
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  const field = (label: string, key: keyof Tariff, suffix: string) => (
    <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
      <span className="muted" style={{ flex: 1 }}>{label}</span>
      <input
        type="number"
        style={{ width: 100, textAlign: 'right' }}
        value={form[key] as number}
        onChange={(e) => setForm({ ...form, [key]: Number(e.target.value) })}
      />
      <span className="muted" style={{ width: 34 }}>{suffix}</span>
    </label>
  );

  return (
    <div className="card">
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 16 }}>
        <strong style={{ fontSize: 17 }}>{vehicleClassLabel[tariff.vehicleClass] ?? tariff.name}</strong>
        <span className="muted">{tariff.vehicleClass}</span>
      </div>

      {field('Суултын хураамж', 'baseFare', '₮')}
      {field('Километр тутам', 'perKm', '₮')}
      {field('Минут тутам', 'perMinute', '₮')}
      {field('Хамгийн бага үнэ', 'minimumFare', '₮')}
      {field('Цуцлалтын хураамж', 'cancellationFee', '₮')}

      <div className="muted" style={{ margin: '12px 0', fontSize: 13 }}>
        5 км, 15 минутын жишээ: <strong>{mnt(form.baseFare + form.perKm * 5 + form.perMinute * 15)}</strong>
      </div>

      <button className="primary" style={{ width: '100%' }} disabled={!dirty || saving} onClick={save}>
        {saving ? 'Хадгалж байна...' : 'Хадгалах'}
      </button>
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

  const submit = async () => {
    setSaving(true);
    try {
      await api.post('/admin/surge', {
        name,
        centerLat: Number(lat),
        centerLng: Number(lng),
        radiusM: Math.round(Number(radiusKm) * 1000),
        multiplier: Number(multiplier),
      });
      setName('');
      onCreated();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="toolbar" style={{ marginTop: 12 }}>
      <input placeholder="Бүсийн нэр" value={name} onChange={(e) => setName(e.target.value)} style={{ width: 180 }} />
      <input placeholder="Өргөрөг" value={lat} onChange={(e) => setLat(e.target.value)} style={{ width: 110 }} />
      <input placeholder="Уртраг" value={lng} onChange={(e) => setLng(e.target.value)} style={{ width: 110 }} />
      <input placeholder="Радиус (км)" value={radiusKm} onChange={(e) => setRadiusKm(e.target.value)} style={{ width: 100 }} />
      <input placeholder="Коэф." value={multiplier} onChange={(e) => setMultiplier(e.target.value)} style={{ width: 80 }} />
      <button className="primary" disabled={!name || saving} onClick={submit}>
        {saving ? 'Нэмж байна...' : 'Бүс нэмэх'}
      </button>
    </div>
  );
}
