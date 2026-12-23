import { useState } from 'react';
import { ApiError, api } from '../api/client';
import { useAsync } from '../api/hooks';
import type { SurgeZone, Tariff, TariffChangeRequest, TariffRequestList, TierRule } from '../api/types';
import { AsyncState, Badge } from '../components/ui';
import { ClassCar } from '../components/ClassCar';
import { confirmDialog } from '../components/confirm';
import { ago, dt, mnt, tierLabel, vehicleClassLabel, VEHICLE_CLASSES } from '../components/format';

export default function TariffsPage() {
  const tariffs = useAsync(() => api.get<{ items: Tariff[] }>('/admin/tariffs'), []);
  // Хоёр шатны баталгаа: шийдэгдээгүй хүсэлтүүд, түүх, энэ админ батлах эрхтэй эсэх
  const requests = useAsync(() => api.get<TariffRequestList>('/admin/tariff-requests'), []);
  const reloadTariffs = async () => { await Promise.all([tariffs.reload(), requests.reload()]); };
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
      <p className="page-sub">
        Ангилал бүрийн үнийг зэрэгцүүлж харж, нүдэнд нь шууд засна.{' '}
        {requests.data && !requests.data.canApprove
          ? <>Өөрчлөлт <strong>батлах эрхтэй хүн баталсны дараа</strong> л хүчин төгөлдөр болно — тэр хүртэл тариф хэвээр.</>
          : 'Хадгалмагц шинэ дуудлагад үйлчилнэ.'}
      </p>
      <p className="page-sub">Аяллын үнэ хамгийн ойрын зуутаар гарна — жишээ нь тооцоо 8,440₮ бол зорчигч <strong>8,400₮</strong>, 8,460₮ бол <strong>8,500₮</strong> төлнө.</p>

      <AsyncState loading={tariffs.loading} error={tariffs.error}>
        {tariffs.data && requests.data && (
          <>
            <PendingRequests list={requests.data} tariffs={tariffs.data.items} onChanged={reloadTariffs} />
            <TariffMatrix
              items={tariffs.data.items}
              canApprove={requests.data.canApprove}
              pending={requests.data.pending}
              onSaved={reloadTariffs}
            />
            <RequestHistory items={requests.data.history} />
          </>
        )}
      </AsyncState>
      {requests.error && <div className="state error" style={{ padding: 10 }}>{requests.error}</div>}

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

/** Тоо бутархайн [d] орноос хэтрээгүй юу (NaN, хоосон = буруу) */
const hasMaxDecimals = (v: number, d: number) => Number.isFinite(v) && Math.abs(v * 10 ** d - Math.round(v * 10 ** d)) < 1e-6;

type NumKey = 'baseFare' | 'perKm' | 'perMinute' | 'minimumFare' | 'commissionPercent' | 'cancellationFee' | 'freeCancelSec' | 'freeWaitingMin' | 'waitingPerMinute' | 'driverCancelPenalty' | 'systemFee';
/** `decimals` — бутархайн орны дээд тоо (өгөөгүй бол бүхэл тоо л зөвшөөрнө) */
interface Field { key: NumKey; label: string; hint?: string; unit: string; step: number; max?: number; decimals?: number }

const PRICE_FIELDS: Field[] = [
  { key: 'baseFare', label: 'Суултын хураамж', hint: 'аялал эхлэхэд нэг удаа', unit: '₮', step: 100 },
  { key: 'perKm', label: 'Километр тутам', unit: '₮', step: 100 },
  { key: 'perMinute', label: 'Минут тутам', hint: 'аяллын хугацаанд', unit: '₮', step: 10 },
  { key: 'minimumFare', label: 'Хамгийн бага үнэ', hint: 'богино аялалд үүнээс бага гарахгүй', unit: '₮', step: 100 },
  { key: 'systemFee', label: 'Гуравдагч системийн төлбөр', hint: 'аялал бүрийн үнэд нэмэгдэнэ; бүхэлдээ платформынх, шимтгэл тооцохгүй (0 = авахгүй)', unit: '₮', step: 50, max: 10000 },
  // Бутархай байж болно (12.5) — серверийн `utils/percent.ts`-тэй ижил дүрэм: 0–50, 2 орон хүртэл
  { key: 'commissionPercent', label: 'Шимтгэлийн хувь', hint: 'платформын авах хувь; бутархай байж болно (ж: 12.5)', unit: '%', step: 0.5, max: 50, decimals: 2 },
];
const RULE_FIELDS: Field[] = [
  { key: 'cancellationFee', label: 'Цуцлалтын хураамж', hint: 'зорчигч: жолооч ирсний дараа эсвэл үнэгүй хугацаанаас хойш', unit: '₮', step: 100 },
  { key: 'freeCancelSec', label: 'Үнэгүй цуцлах хугацаа', hint: 'жолооч хүлээж авснаас хойш', unit: 'сек', step: 30, max: 3600 },
  { key: 'freeWaitingMin', label: 'Үнэгүй хүлээх', hint: 'жолооч ирснээс хойш', unit: 'мин', step: 1, max: 60 },
  { key: 'waitingPerMinute', label: 'Хүлээлгийн төлбөр', hint: 'үнэгүй минутаас хэтэрсэн минут тутам', unit: '₮', step: 100 },
  { key: 'driverCancelPenalty', label: 'Жолоочийн торгууль', hint: 'жолооч хүлээж аваад цуцалбал дэвтрээс', unit: '₮', step: 100 },
];
const ALL_FIELDS = [...PRICE_FIELDS, ...RULE_FIELDS];

/**
 * Тарифын хүснэгт: багана = ангилал (хямдаас үнэтэй рүү тогтсон дарааллаар), мөр = үзүүлэлт.
 * Ангиллуудыг зэрэгцүүлж харьцуулж, нүдэнд нь шууд засна; багана тус бүрийг тусад нь хадгална.
 * Зассан ч хадгалаагүй утгууд (`edits`) өөр багана хадгалахад алдагдахгүй.
 */
function TariffMatrix({ items, canApprove, pending, onSaved }: {
  items: Tariff[];
  /** Батлах эрхтэй бол шууд хадгална; үгүй бол өөрчлөлт хүсэлт болж илгээгдэнэ */
  canApprove: boolean;
  pending: TariffChangeRequest[];
  onSaved: () => Promise<void> | void;
}) {
  const [note, setNote] = useState('');
  // Шийдэгдээгүй хүсэлттэй ангиллыг хэн ч засахгүй (сервер ч зөвшөөрөхгүй) — хүлээгдэж буй утгыг нүдний доор харуулна
  const pendingOf = (t: Tariff) => pending.find((r) => r.vehicleClass === t.vehicleClass);
  const [edits, setEdits] = useState<Record<string, Partial<Record<NumKey, number>>>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const order = (c: string) => { const i = (VEHICLE_CLASSES as readonly string[]).indexOf(c); return i < 0 ? 99 : i; };
  const cols = [...items].sort((a, b) => order(a.vehicleClass) - order(b.vehicleClass));

  const val = (t: Tariff, k: NumKey) => edits[t.vehicleClass]?.[k] ?? t[k];
  const changed = (t: Tariff, k: NumKey) => val(t, k) !== t[k];
  const bad = (t: Tariff, f: Field) => { const v = val(t, f.key); return !hasMaxDecimals(v, f.decimals ?? 0) || v < 0 || (f.max != null && v > f.max); };
  const dirty = (t: Tariff) => ALL_FIELDS.some((f) => changed(t, f.key));
  const invalid = (t: Tariff) => ALL_FIELDS.some((f) => bad(t, f));
  const nameOf = (t: Tariff) => vehicleClassLabel[t.vehicleClass] ?? t.name;
  const dirtyCols = cols.filter(dirty);

  const setVal = (t: Tariff, k: NumKey, v: number) => { setSaved(null); setEdits((e) => ({ ...e, [t.vehicleClass]: { ...e[t.vehicleClass], [k]: v } })); };
  const reset = (t: Tariff) => setEdits((e) => { const n = { ...e }; delete n[t.vehicleClass]; return n; });

  const save = async (list: Tariff[]) => {
    // Батлах эрхтэй хүн шууд хадгалахын өмнө юу өөрчлөгдөхийг харж баталгаажуулна
    if (canApprove && !(await confirmDialog({
      title: 'Тарифыг өөрчлөх үү?',
      subject: list.map(nameOf).join(', '),
      body: list.map((t) => (list.length > 1 ? `${nameOf(t)}\n` : '')
        + ALL_FIELDS.filter((f) => changed(t, f.key)).map((f) => `• ${f.label}: ${showValue(f.key, t[f.key])} → ${showValue(f.key, val(t, f.key))}`).join('\n')).join('\n\n')
        + '\n\nШинэ дуудлагад шууд үйлчилнэ.',
      confirmLabel: 'Өөрчлөх',
    }))) return;
    setError(null); setSaved(null);
    const done: string[] = [];
    for (const t of list) {
      setSaving(t.vehicleClass);
      try {
        const body = Object.fromEntries(ALL_FIELDS.map((f) => [f.key, val(t, f.key)]));
        if (canApprove) await api.patch(`/admin/tariffs/${t.vehicleClass}`, body);
        else await api.post('/admin/tariff-requests', { vehicleClass: t.vehicleClass, changes: body, note: note.trim() || undefined });
        reset(t);
        done.push(nameOf(t));
      } catch (e) {
        setError(`${nameOf(t)}: ${e instanceof ApiError ? e.message : 'хадгалж чадсангүй'}`);
        break;
      }
    }
    setSaving(null);
    if (done.length) {
      setSaved(canApprove
        ? `${done.join(', ')} — хадгалагдлаа. Шинэ дуудлагад шууд үйлчилнэ.`
        : `${done.join(', ')} — батлуулахаар илгээгдлээ. Батлагдах хүртэл тариф хэвээр.`);
      if (!canApprove) setNote('');
    }
    await onSaved();
  };

  /** Идэвхгүй ангилал зорчигчид харагдахгүй, дуудлага авахгүй — шинэ ангиллыг үнээ тогтоосны дараа идэвхжүүлнэ */
  const toggleActive = async (t: Tariff) => {
    const on = !t.isActive;
    if (!(await confirmDialog({
      title: on ? 'Ангиллыг идэвхжүүлэх үү?' : 'Ангиллыг зогсоох уу?',
      subject: nameOf(t),
      body: (on
        ? 'Зорчигчид хүснэгт дэх үнээр харагдаж, дуудлага авч эхэлнэ.'
        : 'Зорчигчид харагдахаа болино.')
        + (canApprove ? '' : '\n\nБатлах эрхтэй хүн баталсны дараа хүчин төгөлдөр болно.'),
      confirmLabel: canApprove ? (on ? 'Идэвхжүүлэх' : 'Зогсоох') : 'Батлуулахаар илгээх',
      tone: on ? undefined : 'danger',
    }))) return;
    setSaving(t.vehicleClass); setError(null); setSaved(null);
    try {
      if (canApprove) await api.patch(`/admin/tariffs/${t.vehicleClass}`, { isActive: on });
      else await api.post('/admin/tariff-requests', { vehicleClass: t.vehicleClass, changes: { isActive: on } });
      setSaved(canApprove
        ? `${nameOf(t)} — ${on ? 'идэвхжлээ' : 'зогслоо'}.`
        : `${nameOf(t)} — ${on ? 'идэвхжүүлэх' : 'зогсоох'} хүсэлт илгээгдлээ.`);
      await onSaved();
    } catch (e) {
      setError(`${nameOf(t)}: ${e instanceof ApiError ? e.message : 'хадгалж чадсангүй'}`);
    } finally { setSaving(null); }
  };

  // Жишээ аяллын үнэ — зассан (хадгалаагүй) утгаар шууд бодно
  const sample = (t: Tariff, km: number, min: number) =>
    Math.round(Math.max(val(t, 'minimumFare'), val(t, 'baseFare') + val(t, 'perKm') * km + val(t, 'perMinute') * min) / 100) * 100
    // Гуравдагч системийн төлбөр дугуйлсны дараа нэмэгдэнэ (серверийн `fare.quote`-тай ижил)
    + val(t, 'systemFee');

  const fieldRow = (f: Field) => (
    <tr key={f.key}>
      <th scope="row">
        {f.label}
        {f.hint && <div className="meta">{f.hint}</div>}
      </th>
      {cols.map((t) => (
        <td key={t.id} className={t.isActive ? '' : 'off'}>
          <div className="tm-cell">
            <input
              type="number" min={0} max={f.max} step={f.step}
              className={`${changed(t, f.key) ? 'changed' : ''} ${bad(t, f) ? 'bad' : ''}`}
              disabled={pendingOf(t) !== undefined}
              value={Number.isNaN(val(t, f.key)) ? '' : val(t, f.key)}
              onChange={(e) => setVal(t, f.key, e.target.value === '' ? NaN : Number(e.target.value))}
              aria-label={`${nameOf(t)} — ${f.label}`}
            />
            <span className="unit">{f.unit}</span>
          </div>
          {pendingOf(t)?.changes[f.key] !== undefined && (
            <div className="tm-pending-val" title="Батлах хүлээж буй шинэ утга">→ {showValue(f.key, pendingOf(t)!.changes[f.key])}</div>
          )}
        </td>
      ))}
    </tr>
  );
  const groupRow = (title: string) => (
    <tr className="tm-group"><th scope="row">{title}</th>{cols.map((t) => <td key={t.id} className={t.isActive ? '' : 'off'} />)}</tr>
  );

  return (
    <>
      {dirtyCols.length > 0 && (
        <div className="tm-unsaved">
          <span>
            Хадгалаагүй өөрчлөлт: <strong>{dirtyCols.map(nameOf).join(', ')}</strong>
            {dirtyCols.some(invalid) && <span className="tm-warn"> · улаан хүрээтэй нүдний утга буруу (хоосон, сөрөг эсвэл хэт их)</span>}
          </span>
          <div className="spacer" />
          {!canApprove && (
            <input
              className="tm-note" maxLength={500} placeholder="Тайлбар — яагаад өөрчилж байгаа (заавал биш)"
              value={note} onChange={(e) => setNote(e.target.value)} aria-label="Хүсэлтийн тайлбар"
            />
          )}
          <button className="sm" disabled={saving !== null} onClick={() => setEdits({})}>Бүгдийг буцаах</button>
          <button className="primary sm" disabled={saving !== null || dirtyCols.some(invalid)} onClick={() => void save(dirtyCols)}>
            {saving ? (canApprove ? 'Хадгалж байна...' : 'Илгээж байна...')
              : canApprove
                ? (dirtyCols.length > 1 ? `Бүгдийг хадгалах (${dirtyCols.length})` : 'Хадгалах')
                : (dirtyCols.length > 1 ? `Батлуулахаар илгээх (${dirtyCols.length})` : 'Батлуулахаар илгээх')}
          </button>
        </div>
      )}
      {error && <div className="state error" style={{ padding: 10, marginBottom: 12 }}>{error}</div>}
      {saved && !error && <div className="tm-saved" role="status">✓ {saved}</div>}

      <div className="table-wrap">
        <table className="tariff-matrix">
          <thead>
            <tr>
              <th>Үзүүлэлт</th>
              {cols.map((t) => (
                <th key={t.id} className={t.isActive ? '' : 'off'}>
                  <ClassCar code={t.vehicleClass} width={76} />
                  <div className="tm-name">{nameOf(t)}</div>
                  <div className="tm-status">
                    {t.isActive ? <Badge status="APPROVED" label="Идэвхтэй" /> : <Badge status="SUSPENDED" label="Идэвхгүй" />}
                    {pendingOf(t) && <div style={{ marginTop: 4 }}><Badge status="PENDING" label="Батлах хүлээж буй" /></div>}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groupRow('Үнэ')}
            {PRICE_FIELDS.map(fieldRow)}
            {groupRow('Цуцлалт, хүлээлт')}
            {RULE_FIELDS.map(fieldRow)}
            {groupRow('Жишээ аяллын үнэ')}
            <tr>
              <th scope="row">5 км · 15 мин<div className="meta">хотын дотор</div></th>
              {cols.map((t) => <td key={t.id} className={`tm-sample ${t.isActive ? '' : 'off'}`}>{mnt(sample(t, 5, 15))}</td>)}
            </tr>
            <tr>
              <th scope="row">18 км · 35 мин<div className="meta">нисэх буудал</div></th>
              {cols.map((t) => <td key={t.id} className={`tm-sample ${t.isActive ? '' : 'off'}`}>{mnt(sample(t, 18, 35))}</td>)}
            </tr>
            <tr className="tm-actions">
              <th scope="row"></th>
              {cols.map((t) => (
                <td key={t.id}>
                  {pendingOf(t) ? (
                    <span className="meta">Хүсэлт шийдэгдэх хүртэл засахгүй</span>
                  ) : dirty(t) ? (
                    <>
                      <button className="primary sm" disabled={saving !== null || invalid(t)} onClick={() => void save([t])}>
                        {saving === t.vehicleClass ? '...' : canApprove ? 'Хадгалах' : 'Илгээх'}
                      </button>
                      <button className="sm" disabled={saving !== null} onClick={() => reset(t)}>Буцаах</button>
                    </>
                  ) : (
                    <button className={t.isActive ? 'sm' : 'primary sm'} disabled={saving !== null} onClick={() => void toggleActive(t)}>
                      {t.isActive ? 'Зогсоох' : 'Идэвхжүүлэх'}
                    </button>
                  )}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <div className="meta" style={{ marginTop: 8 }}>
        {!canApprove && 'Таны өөрчлөлт хүсэлт болж илгээгдэнэ — батлах эрхтэй хүн баталсны дараа хүчин төгөлдөр болно. '}
        Зассан нүд улбар шар хүрээтэй болно. Идэвхгүй ангилал (бүдэг багана) зорчигчид харагдахгүй — үнээ тогтоож хадгалаад «Идэвхжүүлэх» дарна.
      </div>
    </>
  );
}

/** Талбарын утгыг нэгжтэй нь: «1,500₮», «12.5%», «120 сек», «Идэвхтэй» */
function showValue(key: string, v: number | boolean | undefined): string {
  if (key === 'isActive') return v ? 'Идэвхтэй' : 'Идэвхгүй';
  const f = ALL_FIELDS.find((x) => x.key === key);
  if (typeof v !== 'number' || Number.isNaN(v)) return '—';
  const n = v.toLocaleString('en-US');
  return !f ? n : f.unit === '₮' || f.unit === '%' ? `${n}${f.unit}` : `${n} ${f.unit}`;
}
const fieldLabel = (key: string) => (key === 'isActive' ? 'Төлөв' : ALL_FIELDS.find((f) => f.key === key)?.label ?? key);
/** Хүснэгтийн мөрийн дарааллаар, төлөв сүүлд */
const changeKeys = (r: TariffChangeRequest) =>
  [...ALL_FIELDS.map((f) => f.key as string), 'isActive'].filter((k) => r.changes[k] !== undefined);

function ChangeList({ r, current }: { r: TariffChangeRequest; current?: Tariff }) {
  return (
    <table className="tr-changes">
      <tbody>
        {changeKeys(r).map((k) => {
          // Шийдэгдээгүй хүсэлтэд «хуучин» = ОДООГИЙН тариф (хүсэлт гарснаас хойш солигдсон байж болно)
          const old = current ? (current as unknown as Record<string, number | boolean>)[k] : r.before[k];
          return (
            <tr key={k}>
              <th scope="row">{fieldLabel(k)}</th>
              <td className="old">{showValue(k, old)}</td>
              <td className="arrow">→</td>
              <td className="new">{showValue(k, r.changes[k])}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/**
 * Батлах хүлээж буй өөрчлөлтүүд. Батлах эрхтэй хүнд «Батлах / Татгалзах», илгээсэн хүнд «Буцааж авах».
 * Батлах хүртэл тариф хэвээр — хүснэгтэд одоогийн утга, нүдний доор хүлээгдэж буй шинэ утга харагдана.
 */
function PendingRequests({ list, tariffs, onChanged }: { list: TariffRequestList; tariffs: Tariff[]; onChanged: () => Promise<void> | void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  if (!list.pending.length) return null;
  const nameOf = (r: TariffChangeRequest) => vehicleClassLabel[r.vehicleClass] ?? r.vehicleClass;

  const act = async (r: TariffChangeRequest, what: 'approve' | 'reject' | 'cancel', note?: string) => {
    setBusy(r.id); setError(null);
    try {
      await api.post(`/admin/tariff-requests/${r.id}/${what}`, note ? { note } : {});
      setRejecting(null); setReason('');
    } catch (e) {
      setError(`${nameOf(r)}: ${e instanceof ApiError ? e.message : 'үйлдэл амжилтгүй'}`);
    } finally {
      setBusy(null);
      await onChanged();
    }
  };
  const approve = async (r: TariffChangeRequest) => {
    if (!(await confirmDialog({
      title: 'Тарифын өөрчлөлтийг батлах уу?',
      subject: `${nameOf(r)} · ${r.requestedByName}`,
      body: changeKeys(r).map((k) => `• ${fieldLabel(k)}: ${showValue(k, (tariffs.find((t) => t.vehicleClass === r.vehicleClass) as unknown as Record<string, number | boolean> | undefined)?.[k] ?? r.before[k])} → ${showValue(k, r.changes[k])}`).join('\n')
        + '\n\nБаталмагц шинэ дуудлагад шууд үйлчилнэ.',
      confirmLabel: 'Батлах',
    }))) return;
    await act(r, 'approve');
  };
  const cancel = async (r: TariffChangeRequest) => {
    if (!(await confirmDialog({ title: 'Хүсэлтээ буцааж авах уу?', subject: nameOf(r), body: 'Тариф хэвээр үлдэнэ.', confirmLabel: 'Буцааж авах', tone: 'danger' }))) return;
    await act(r, 'cancel');
  };

  return (
    <div className="tr-pending">
      <div className="tr-title">Батлах хүлээж буй өөрчлөлт <span className="nav-count">{list.pending.length}</span></div>
      {!list.canApprove && <div className="meta" style={{ marginBottom: 10 }}>Батлах эрхтэй хүн шийдэх хүртэл тариф хэвээр.</div>}
      {error && <div className="state error" style={{ padding: 10, marginBottom: 10 }}>{error}</div>}
      <div className="tr-cards">
        {list.pending.map((r) => (
          <div className="card tr-card" key={r.id}>
            <div className="tr-head">
              <ClassCar code={r.vehicleClass} width={56} />
              <div>
                <strong>{nameOf(r)}</strong>
                <div className="meta">{r.requestedByName} · {ago(r.createdAt)}</div>
              </div>
            </div>
            <ChangeList r={r} current={tariffs.find((t) => t.vehicleClass === r.vehicleClass)} />
            {r.note && <div className="tr-note">«{r.note}»</div>}
            {rejecting === r.id ? (
              <div className="tr-reject">
                <input autoFocus maxLength={500} placeholder="Татгалзах шалтгаан (заавал биш)" value={reason} onChange={(e) => setReason(e.target.value)} />
                <div className="row">
                  <button className="danger sm" disabled={busy !== null} onClick={() => void act(r, 'reject', reason.trim() || undefined)}>Татгалзах</button>
                  <button className="sm" disabled={busy !== null} onClick={() => { setRejecting(null); setReason(''); }}>Болих</button>
                </div>
              </div>
            ) : (
              <div className="row tr-actions">
                {list.canApprove && (
                  <>
                    <button className="primary sm" disabled={busy !== null} onClick={() => void approve(r)}>{busy === r.id ? '...' : 'Батлах'}</button>
                    <button className="danger sm" disabled={busy !== null} onClick={() => { setRejecting(r.id); setReason(''); }}>Татгалзах</button>
                  </>
                )}
                {!list.canApprove && r.requestedById === list.me && (
                  <button className="sm" disabled={busy !== null} onClick={() => void cancel(r)}>Хүсэлтээ буцааж авах</button>
                )}
                {!list.canApprove && r.requestedById !== list.me && <span className="meta">Шийдвэр хүлээж байна</span>}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

const REQUEST_STATUS: Record<TariffChangeRequest['status'], [string, string]> = {
  PENDING: ['PENDING', 'Хүлээгдэж буй'],
  APPROVED: ['APPROVED', 'Батлагдсан'],
  REJECTED: ['REJECTED', 'Татгалзсан'],
  CANCELLED: ['NONE', 'Буцааж авсан'],
};

/** Сүүлийн өөрчлөлтүүд: хэн хүссэн, хэн шийдсэн, юу нь юу болсон */
function RequestHistory({ items }: { items: TariffChangeRequest[] }) {
  const [open, setOpen] = useState(false);
  if (!items.length) return null;
  return (
    <div style={{ marginTop: 14 }}>
      <button className="sm" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        {open ? 'Өөрчлөлтийн түүхийг нуух' : `Өөрчлөлтийн түүх (${items.length})`}
      </button>
      {open && (
        <div className="table-wrap" style={{ marginTop: 10 }}>
          <table>
            <thead>
              <tr><th>Огноо</th><th>Ангилал</th><th>Өөрчлөлт</th><th>Хүссэн</th><th>Шийдсэн</th><th>Төлөв</th></tr>
            </thead>
            <tbody>
              {items.map((r) => (
                <tr key={r.id}>
                  <td className="nowrap">{dt(r.decidedAt ?? r.createdAt)}</td>
                  <td className="nowrap"><strong>{vehicleClassLabel[r.vehicleClass] ?? r.vehicleClass}</strong></td>
                  <td>
                    <ChangeList r={r} />
                    {r.note && <div className="meta">«{r.note}»</div>}
                  </td>
                  <td className="nowrap">{r.requestedByName}</td>
                  <td className="nowrap">
                    {r.direct ? <span className="meta">шууд өөрчилсөн</span> : r.status === 'CANCELLED' ? '—' : r.decidedByName ?? '—'}
                    {r.decisionNote && <div className="meta">«{r.decisionNote}»</div>}
                  </td>
                  <td><Badge status={REQUEST_STATUS[r.status][0]} label={REQUEST_STATUS[r.status][1]} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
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
  const [error, setError] = useState<string | null>(null);
  // Шимтгэлийн хувь: 0–50, бутархай 2 орон хүртэл (тарифынхтай ижил дүрэм)
  const pct = form.commissionPercent;
  const pctBad = pct != null && (!hasMaxDecimals(pct, 2) || pct < 0 || pct > 50);
  const save = async () => {
    setSaving(true); setError(null);
    try { await api.put(`/admin/tiers/${rule.tier}`, form); onSaved(); }
    catch (e) { setError(e instanceof ApiError ? e.message : 'Хадгалж чадсангүй'); }
    finally { setSaving(false); }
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
      {row('Шимтгэлийн хувь (хоосон = тарифынх)', <input type="number" min={0} max={50} step={0.5} style={{ width: 90, textAlign: 'right', borderColor: pctBad ? 'var(--danger, #d92d20)' : undefined }} value={form.commissionPercent ?? ''} onChange={(e) => setForm({ ...form, commissionPercent: e.target.value === '' ? null : Number(e.target.value) })} />)}
      {pctBad && <div className="muted" style={{ color: 'var(--danger, #d92d20)', fontSize: 12, marginBottom: 8 }}>Хувь 0–50 хооронд, бутархай 2 орон хүртэл</div>}
      {error && <div className="muted" style={{ color: 'var(--danger, #d92d20)', fontSize: 12, marginBottom: 8 }}>{error}</div>}
      <button className="primary" style={{ width: '100%' }} disabled={!dirty || saving || pctBad} onClick={() => void save()}>{saving ? 'Хадгалж байна...' : 'Хадгалах'}</button>
    </div>
  );
}
