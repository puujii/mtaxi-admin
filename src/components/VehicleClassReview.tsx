import { useState } from 'react';
import { ApiError, api } from '../api/client';
import { ClassCar } from './ClassCar';
import { VEHICLE_CLASSES, vehicleClassLabel } from './format';
import { confirmDialog } from './confirm';

interface ReviewVehicle {
  id: string;
  plateNumber: string;
  vehicleClass: string;
  extraClasses?: string[];
  approvedClasses?: string[];
  requestedClasses?: string[];
}

/** Жолоочийн хүссэн ч хараахан баталгаажаагүй ангиллууд */
export const pendingClasses = (v: { approvedClasses?: string[]; requestedClasses?: string[] }): string[] =>
  (v.requestedClasses ?? []).filter((c) => !(v.approvedClasses ?? []).includes(c));

/**
 * Машины ангиллыг баталгаажуулах хэсэг (Тээврийн хэрэгсэл хуудас ба жолоочийн цонхонд).
 *
 * Жолооч явахыг хүссэн ангиллаа сонгодог; оператор энд чагталж баталгаажуулсан ангиллаас л жолооч
 * апп дээрээ асааж/унтрааж явна. Хүссэн ангилал «хүссэн» тэмдэгтэй, анхдагчаар чагттай гарна.
 */
export default function VehicleClassReview({ vehicle, onSaved }: { vehicle: ReviewVehicle; onSaved: () => void }) {
  const approved = vehicle.approvedClasses ?? [];
  const requested = vehicle.requestedClasses ?? [];
  const pending = pendingClasses(vehicle);
  // Хүлээгдэж буй хүсэлттэй бол түүнийг оруулаад чагталсан байдлаар эхэлнэ — оператор хасаж болно
  const [picked, setPicked] = useState<string[]>(() => VEHICLE_CLASSES.filter((c) => approved.includes(c) || pending.includes(c)));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const same = picked.length === approved.length && picked.every((c) => approved.includes(c));
  const active = [vehicle.vehicleClass, ...(vehicle.extraClasses ?? [])].filter((c) => approved.includes(c));

  const save = async () => {
    const names = (list: string[]) => list.map((c) => vehicleClassLabel[c] ?? c).join(', ');
    const added = picked.filter((c) => !approved.includes(c));
    const removed = approved.filter((c) => !picked.includes(c));
    const ok = picked.length === 0
      ? await confirmDialog({ title: 'Бүх ангиллын баталгааг цуцлах уу?', subject: vehicle.plateNumber, body: 'Жолооч энэ машинаар дуудлага авч чадахгүй болно.', confirmLabel: 'Цуцлах', cancelLabel: 'Болих', tone: 'danger' })
      : await confirmDialog({
          title: approved.length === 0 ? 'Ангиллыг батлах уу?' : 'Ангиллыг шинэчлэх үү?',
          subject: `${vehicle.plateNumber}\n${names(picked)}`,
          body: [added.length ? `Нэмэгдэх: ${names(added)}` : '', removed.length ? `Хасагдах: ${names(removed)}` : '', 'Жолооч зөвхөн баталгаажсан ангиллаар дуудлага авна.'].filter(Boolean).join('\n'),
          confirmLabel: approved.length === 0 ? 'Батлах' : 'Шинэчлэх',
        });
    if (!ok) return;
    setSaving(true); setError(null);
    try {
      await api.patch(`/admin/vehicles/${vehicle.id}`, { approvedClasses: picked });
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Хадгалж чадсангүй');
    } finally { setSaving(false); }
  };

  return (
    <div>
      <div className="field-label">
        Баталгаажсан ангилал
        {pending.length > 0 && <span className="badge amber" style={{ marginLeft: 8 }}>Хүсэлт хүлээгдэж байна</span>}
        {approved.length === 0 && pending.length === 0 && <span className="badge red" style={{ marginLeft: 8 }}>Баталгаажаагүй</span>}
      </div>
      {/* Ангилал бүр машиныхаа зурагтай карт — чагталсан нь хүрээтэй; жолоочийн хүссэн нь «хүссэн» тэмдэгтэй */}
      <div className="class-picks">
        {VEHICLE_CLASSES.map((c) => (
          <label key={c} className={`class-pick ${picked.includes(c) ? 'on' : ''} ${pending.includes(c) ? 'pending' : ''}`}>
            <input
              type="checkbox"
              checked={picked.includes(c)}
              onChange={(e) => setPicked(e.target.checked ? VEHICLE_CLASSES.filter((x) => x === c || picked.includes(x)) : picked.filter((x) => x !== c))}
            />
            <ClassCar code={c} width={84} />
            <span className="name" style={{ fontWeight: requested.includes(c) ? 700 : 500 }}>{vehicleClassLabel[c]}</span>
            {pending.includes(c) && <span className="badge amber">хүссэн</span>}
          </label>
        ))}
      </div>
      <div className="meta" style={{ marginTop: 6 }}>
        {approved.length === 0
          ? 'Жолооч зөвхөн баталгаажсан ангиллаар дуудлага авна. Нэг ч ангилал баталгаажаагүй бол ээлж эхлүүлж чадахгүй.'
          : `Жолоочийн одоо асаасан: ${active.length ? active.map((c) => vehicleClassLabel[c] ?? c).join(', ') : '—'}`}
      </div>
      {error && <div className="state error" style={{ padding: 8, marginTop: 6 }}>{error}</div>}
      <button className={pending.length > 0 || approved.length === 0 ? 'primary sm' : 'sm'} style={{ marginTop: 8 }} disabled={saving || (same && pending.length === 0)} onClick={() => void save()}>
        {saving ? 'Хадгалж байна...' : approved.length === 0 ? 'Ангилал батлах' : 'Ангиллыг шинэчлэх'}
      </button>
    </div>
  );
}
