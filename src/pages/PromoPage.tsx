import { useState } from 'react';
import { api } from '../api/client';
import { useAsync } from '../api/hooks';
import type { PromoReport } from '../api/types';
import { AsyncState, Badge } from '../components/ui';
import { dt, mnt } from '../components/format';

export default function PromoPage() {
  const report = useAsync(() => api.get<PromoReport>('/admin/promo'), []);
  const [creating, setCreating] = useState(false);

  const deactivate = async (id: string, code: string) => {
    if (!confirm(`"${code}" кодыг идэвхгүй болгох уу?`)) return;
    await api.delete(`/admin/promo/${id}`);
    await report.reload();
  };

  return (
    <>
      <h1 className="page-title">Урамшуулал</h1>
      <p className="page-sub">Хөнгөлөлтийн код, найз урих хөтөлбөрийн хяналт</p>

      <div className="toolbar">
        <button className="sm" onClick={() => setCreating(true)}>+ Шинэ код</button>
        <div className="spacer" />
        {report.data && (
          <span className="muted">
            Нийт зарцуулсан: <strong>{mnt(report.data.totalSpent)}</strong>
          </span>
        )}
      </div>

      <AsyncState
        loading={report.loading}
        error={report.error}
        empty={report.data?.codes.length === 0}
        emptyText="Урамшууллын код үүсгээгүй байна"
      >
        <table>
          <thead>
            <tr>
              <th>Код</th>
              <th>Хөнгөлөлт</th>
              <th className="num">Ашигласан</th>
              <th className="num">Зарцуулсан</th>
              <th>Дуусах</th>
              <th>Төлөв</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {report.data?.codes.map((c) => (
              <tr key={c.id}>
                <td>
                  <strong>{c.code}</strong>
                  {c.isReferral && <div className="muted" style={{ fontSize: 11 }}>найз урих</div>}
                </td>
                <td>{c.type === 'PERCENT' ? `${c.value}%` : mnt(c.value)}</td>
                <td className="num">
                  {c.uses}
                  {c.maxUses > 0 && <span className="muted"> / {c.maxUses}</span>}
                </td>
                <td className="num">{mnt(c.spent)}</td>
                <td>{c.endsAt ? dt(c.endsAt) : <span className="muted">хугацаагүй</span>}</td>
                <td>
                  <Badge
                    status={c.isActive ? 'APPROVED' : 'SUSPENDED'}
                    label={c.isActive ? 'Идэвхтэй' : 'Идэвхгүй'}
                  />
                </td>
                <td>
                  {c.isActive && !c.isReferral && (
                    <button className="sm" onClick={() => void deactivate(c.id, c.code)}>
                      Идэвхгүй болгох
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </AsyncState>

      {creating && (
        <CreatePromo
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            void report.reload();
          }}
        />
      )}
    </>
  );
}

function CreatePromo({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [code, setCode] = useState('');
  const [type, setType] = useState<'PERCENT' | 'FIXED'>('PERCENT');
  const [value, setValue] = useState('20');
  const [maxDiscount, setMaxDiscount] = useState('');
  const [minFare, setMinFare] = useState('');
  const [maxUses, setMaxUses] = useState('');
  const [maxPerUser, setMaxPerUser] = useState('1');
  const [endsAt, setEndsAt] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (code.trim().length < 3) {
      setError('Код 3-аас дээш тэмдэгттэй байна');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api.post('/admin/promo', {
        code: code.trim().toUpperCase(),
        type,
        value: Number(value),
        maxDiscount: Number(maxDiscount) || 0,
        minFare: Number(minFare) || 0,
        maxUses: Number(maxUses) || 0,
        maxPerUser: Number(maxPerUser) || 1,
        endsAt: endsAt || undefined,
      });
      onCreated();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Код үүсгэж чадсангүй');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer narrow" onClick={(e) => e.stopPropagation()}>
        <div className="toolbar">
          <strong>Шинэ урамшууллын код</strong>
          <div className="spacer" />
          <button className="sm" onClick={onClose}>Хаах</button>
        </div>

        <div className="form">
          <label>
            Код
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="ЖИШЭЭ: ZUN2026"
            />
          </label>

          <label>
            Төрөл
            <select value={type} onChange={(e) => setType(e.target.value as 'PERCENT' | 'FIXED')}>
              <option value="PERCENT">Хувиар</option>
              <option value="FIXED">Тогтмол дүнгээр</option>
            </select>
          </label>

          <label>
            {type === 'PERCENT' ? 'Хувь (1–100)' : 'Дүн (₮)'}
            <input type="number" value={value} onChange={(e) => setValue(e.target.value)} />
          </label>

          {type === 'PERCENT' && (
            <label>
              Хөнгөлөлтийн дээд хязгаар (₮) — 0 бол хязгааргүй
              <input type="number" value={maxDiscount} onChange={(e) => setMaxDiscount(e.target.value)} placeholder="0" />
            </label>
          )}

          <label>
            Аялалын доод үнэ (₮) — 0 бол хязгааргүй
            <input type="number" value={minFare} onChange={(e) => setMinFare(e.target.value)} placeholder="0" />
          </label>

          <label>
            Нийт ашиглах хязгаар — 0 бол хязгааргүй
            <input type="number" value={maxUses} onChange={(e) => setMaxUses(e.target.value)} placeholder="0" />
          </label>

          <label>
            Нэг хэрэглэгч хэдэн удаа
            <input type="number" value={maxPerUser} onChange={(e) => setMaxPerUser(e.target.value)} />
          </label>

          <label>
            Дуусах огноо — хоосон бол хугацаагүй
            <input type="date" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
          </label>

          {error && <div className="state error">{error}</div>}

          <button disabled={saving} onClick={() => void submit()}>
            {saving ? 'Үүсгэж байна...' : 'Код үүсгэх'}
          </button>
        </div>
      </div>
    </div>
  );
}
