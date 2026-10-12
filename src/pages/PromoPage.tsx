import { useState } from 'react';
import { ApiError, api } from '../api/client';
import { useAsync } from '../api/hooks';
import type { PromoReport } from '../api/types';
import { AsyncState, Badge } from '../components/ui';
import { dt, mnt } from '../components/format';

export default function PromoPage() {
  const report = useAsync(() => api.get<PromoReport>('/admin/promo'), []);
  const [creating, setCreating] = useState(false);
  const [showInactive, setShowInactive] = useState(false);
  // Найз урих код хэрэглэгч бүрд автоматаар үүсдэг тул жагсаалтыг дүүргэнэ — анхдагчаар нууна
  const [showReferral, setShowReferral] = useState(false);

  const deactivate = async (id: string, code: string) => {
    if (!confirm(`"${code}" кодыг идэвхгүй болгох уу? Дахин идэвхжүүлэх боломжгүй.`)) return;
    await api.delete(`/admin/promo/${id}`);
    await report.reload();
  };

  const codes = (report.data?.codes ?? []).filter((c) => (showInactive || c.isActive) && (showReferral || !c.isReferral));
  const activeCount = report.data?.codes.filter((c) => c.isActive && !c.isReferral).length ?? 0;
  const referralCount = report.data?.codes.filter((c) => c.isReferral).length ?? 0;
  const referralUses = report.data?.codes.filter((c) => c.isReferral).reduce((s, c) => s + c.uses, 0) ?? 0;
  const totalUses = report.data?.codes.reduce((s, c) => s + c.uses, 0) ?? 0;

  return (
    <>
      <h1 className="page-title">Урамшуулал</h1>
      <p className="page-sub">Хөнгөлөлтийн код, найз урих хөтөлбөрийн хяналт</p>

      <AsyncState loading={report.loading} error={report.error}>
        {report.data && (
          <div className="cards" style={{ marginBottom: 20 }}>
            <div className="card"><div className="label">Идэвхтэй код</div><div className="value">{activeCount}</div><div className="meta">хөнгөлөлтийн код</div></div>
            <div className="card"><div className="label">Найз урих код</div><div className="value">{referralCount}</div><div className="meta">ашигласан {referralUses}</div></div>
            <div className="card"><div className="label">Нийт ашигласан</div><div className="value">{totalUses}</div></div>
            <div className="card">
              <div className="label">Нийт зарцуулсан</div>
              <div className="value">{mnt(report.data.totalSpent)}</div>
              <div className="meta">хөнгөлөлтөөр олгосон дүн</div>
            </div>
          </div>
        )}
      </AsyncState>

      <div className="toolbar">
        <button className="primary" onClick={() => setCreating(true)}>+ Шинэ код</button>
        <label className="row muted" style={{ gap: 6, cursor: 'pointer' }}>
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
          идэвхгүйг ч харуулах
        </label>
        <label className="row muted" style={{ gap: 6, cursor: 'pointer' }}>
          <input type="checkbox" checked={showReferral} onChange={(e) => setShowReferral(e.target.checked)} />
          найз урих кодыг харуулах
        </label>
        <div className="spacer" />
        <button onClick={() => void report.reload()}>Шинэчлэх</button>
      </div>

      <AsyncState
        loading={report.loading}
        error={report.error}
        empty={codes.length === 0}
        emptyText="Хөнгөлөлтийн код байхгүй — «+ Шинэ код» дарж үүсгэнэ" 
      >
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Код</th>
                <th>Хөнгөлөлт</th>
                <th>Ашигласан</th>
                <th className="num">Зарцуулсан</th>
                <th>Дуусах</th>
                <th>Төлөв</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {codes.map((c) => {
                const expired = c.endsAt != null && new Date(c.endsAt) < new Date();
                const exhausted = c.maxUses > 0 && c.uses >= c.maxUses;
                return (
                  <tr key={c.id}>
                    <td>
                      <strong style={{ fontFamily: 'ui-monospace, monospace' }}>{c.code}</strong>
                      {c.isReferral && <div className="meta">найз урих</div>}
                    </td>
                    <td>{c.type === 'PERCENT' ? `${c.value}%` : mnt(c.value)}</td>
                    <td className="nowrap">
                      {c.uses}
                      {c.maxUses > 0 && <span className="muted"> / {c.maxUses}</span>}
                      {c.maxUses > 0 && (
                        <div style={{ height: 4, background: '#eceff2', borderRadius: 2, marginTop: 4, width: 90 }}>
                          <div style={{ height: 4, borderRadius: 2, background: exhausted ? 'var(--danger)' : 'var(--brand)', width: `${Math.min(100, (c.uses / c.maxUses) * 100)}%` }} />
                        </div>
                      )}
                    </td>
                    <td className="num">{mnt(c.spent)}</td>
                    <td className="nowrap">
                      {c.endsAt ? (
                        <span className={expired ? 'neg' : ''}>{dt(c.endsAt).slice(0, 10)}</span>
                      ) : <span className="muted">хугацаагүй</span>}
                    </td>
                    <td>
                      {!c.isActive ? <Badge status="SUSPENDED" label="Идэвхгүй" />
                        : expired ? <Badge status="NONE" label="Хугацаа дууссан" />
                        : exhausted ? <Badge status="NONE" label="Хязгаар дүүрсэн" />
                        : <Badge status="APPROVED" label="Идэвхтэй" />}
                    </td>
                    <td>
                      {c.isActive && !c.isReferral && (
                        <button className="sm" onClick={() => void deactivate(c.id, c.code)}>
                          Идэвхгүй болгох
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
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

  const numValue = Number(value);
  const valid =
    code.trim().length >= 3 &&
    Number.isFinite(numValue) && numValue > 0 &&
    (type !== 'PERCENT' || numValue <= 100);

  // Жишээ: 20,000₮-ийн аялалд хэдэн төгрөг хөнгөлөхийг харуулна
  const sample = 20_000;
  const sampleDiscount = type === 'PERCENT'
    ? Math.min(Math.round(sample * numValue / 100), Number(maxDiscount) || Infinity)
    : Math.min(numValue, sample);

  const submit = async () => {
    if (!valid) {
      setError(type === 'PERCENT' && numValue > 100 ? 'Хувь 100-аас ихгүй байна' : 'Код 3-аас дээш тэмдэгттэй, дүн эерэг байна');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api.post('/admin/promo', {
        code: code.trim().toUpperCase(),
        type,
        value: numValue,
        maxDiscount: Number(maxDiscount) || 0,
        minFare: Number(minFare) || 0,
        maxUses: Number(maxUses) || 0,
        maxPerUser: Number(maxPerUser) || 1,
        endsAt: endsAt || undefined,
      });
      onCreated();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Код үүсгэж чадсангүй');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer narrow" onClick={(e) => e.stopPropagation()}>
        <div className="toolbar">
          <strong style={{ fontSize: 18 }}>Шинэ урамшууллын код</strong>
          <div className="spacer" />
          <button className="sm" onClick={onClose}>Хаах</button>
        </div>

        <div className="form">
          <label>
            Код
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s+/g, ''))}
              placeholder="ЖИШЭЭ: ZUN2026"
              autoFocus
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
            <input type="number" min={1} max={type === 'PERCENT' ? 100 : undefined} value={value} onChange={(e) => setValue(e.target.value)} />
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
            <input type="number" min={1} value={maxPerUser} onChange={(e) => setMaxPerUser(e.target.value)} />
          </label>

          <label>
            Дуусах огноо — хоосон бол хугацаагүй
            <input type="date" value={endsAt} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setEndsAt(e.target.value)} />
          </label>

          <div className="panel" style={{ marginBottom: 0 }}>
            <div className="muted">Жишээ: {mnt(sample)}-ийн аялалд</div>
            <div><strong>{Number.isFinite(sampleDiscount) && sampleDiscount > 0 ? `−${mnt(sampleDiscount)}` : '—'}</strong> хөнгөлнө</div>
          </div>

          {error && <div className="state error" style={{ padding: 8 }}>{error}</div>}

          <button className="primary" disabled={saving || !valid} onClick={() => void submit()}>
            {saving ? 'Үүсгэж байна...' : 'Код үүсгэх'}
          </button>
        </div>
      </div>
    </div>
  );
}
