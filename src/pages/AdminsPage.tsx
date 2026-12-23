import { useEffect, useMemo, useState } from 'react';

import { ApiError, api } from '../api/client';
import type { AdminMe, AdminUser } from '../api/types';
import { ALL_PERMS, PERMS, PERM_PRESETS, type PermKey, isSuper, permsLabel } from '../permissions';
import { dt } from '../components/format';

/** Санамсаргүй хүчтэй нууц үг — үүсгэгч нь нэг удаа хуулж жолоочид/ажилтанд дамжуулна */
function randomPassword(len = 14) {
  const abc = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const a = new Uint32Array(len);
  crypto.getRandomValues(a);
  return Array.from(a, (n) => abc[n % abc.length]).join('');
}

export default function AdminsPage({ me, onMeChanged }: { me: AdminMe; onMeChanged: () => void }) {
  const [items, setItems] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<AdminUser | null>(null);

  const load = () => {
    api.get<{ items: AdminUser[] }>('/admin/admins')
      .then((r) => setItems(r.items))
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Уншиж чадсангүй'));
  };
  useEffect(load, []);

  const act = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      load();
      onMeChanged();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Үйлдэл амжилтгүй');
    }
  };

  return (
    <div>
      <h1 className="page-title">Админ хэрэглэгч</h1>
      <p className="page-sub">
        Самбарт нэвтрэх ажилтнууд — эрх олгох, идэвхгүй болгох{items ? ` · нийт ${items.length}` : ''}
      </p>

      <div className="toolbar">
        <div className="spacer" />
        <button className="primary" onClick={() => setAdding(true)}>Админ нэмэх</button>
      </div>

      {error && <div className="state error">{error}</div>}
      {!items ? (
        <div className="state">Ачаалж байна...</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Хэрэглэгч</th><th>Эрх</th><th>Төлөв</th><th>Үүсгэсэн</th><th>Үйлдэл</th></tr>
            </thead>
            <tbody>
              {items.map((a) => {
                const self = a.id === me.id;
                const locked = a.lockedUntil && new Date(a.lockedUntil) > new Date();
                return (
                  <tr key={a.id}>
                    <td>
                      <div><strong>{a.name ?? 'Нэргүй'}</strong>{self && <span className="muted"> · та</span>}</div>
                      <div className="muted">{a.username}{a.email ? ` · ${a.email}` : ''}</div>
                    </td>
                    <td style={{ maxWidth: 380 }}>
                      {isSuper(a.adminPerms)
                        ? <span className="badge green">Бүх эрх</span>
                        : <span className="muted">{permsLabel(a.adminPerms)}</span>}
                    </td>
                    <td className="nowrap">
                      {a.isActive ? <span className="badge green">Идэвхтэй</span> : <span className="badge">Идэвхгүй</span>}
                      {locked && <div className="muted">түгжээтэй</div>}
                    </td>
                    <td className="nowrap muted">{dt(a.createdAt)}</td>
                    <td className="nowrap">
                      <button className="sm" onClick={() => setEditing(a)}>Засах</button>{' '}
                      {!self && (
                        <>
                          <button className="sm" onClick={() => void act(() => api.patch(`/admin/admins/${a.id}`, { isActive: !a.isActive }))}>
                            {a.isActive ? 'Идэвхгүй' : 'Идэвхжүүлэх'}
                          </button>{' '}
                          <button
                            className="sm danger"
                            onClick={() => {
                              if (window.confirm(`${a.name ?? a.username} админыг устгах уу? Буцаах боломжгүй.`)) {
                                void act(() => api.delete(`/admin/admins/${a.id}`));
                              }
                            }}
                          >Устгах</button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {adding && <AdminForm onClose={() => setAdding(false)} onSaved={() => { setAdding(false); load(); }} />}
      {editing && (
        <AdminForm
          existing={editing}
          self={editing.id === me.id}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load(); onMeChanged(); }}
        />
      )}
    </div>
  );
}

/** Нэмэх, засах нэг цонх. `existing` байвал засвар. */
function AdminForm({ existing, self, onClose, onSaved }: { existing?: AdminUser; self?: boolean; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(existing?.name ?? '');
  const [username, setUsername] = useState(existing?.username ?? '');
  const [email, setEmail] = useState(existing?.email ?? '');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [perms, setPerms] = useState<string[]>(existing?.adminPerms ?? []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const superAdmin = perms.includes('*');
  const valid = useMemo(() => {
    if (name.trim().length < 2) return false;
    if (existing) return true;
    return /^[a-z0-9._-]{3,32}$/.test(username.trim().toLowerCase()) && password.length >= 10 && perms.length > 0;
  }, [name, username, password, perms, existing]);

  const toggle = (k: PermKey) => setPerms((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p.filter((x) => x !== '*'), k]));

  const submit = async () => {
    setSaving(true); setError(null);
    try {
      if (existing) {
        await api.patch(`/admin/admins/${existing.id}`, {
          name: name.trim(),
          email: email.trim(),
          ...(self ? {} : { perms }),
        });
        if (password) await api.post(`/admin/admins/${existing.id}/password`, { password });
      } else {
        await api.post('/admin/admins', {
          username: username.trim().toLowerCase(),
          password,
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim(),
          perms,
        });
      }
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Хадгалж чадсангүй');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer narrow" onClick={(e) => e.stopPropagation()}>
        <div className="toolbar">
          <strong style={{ fontSize: 18 }}>{existing ? 'Админ засах' : 'Админ нэмэх'}</strong>
          <div className="spacer" />
          <button className="sm" onClick={onClose}>Хаах</button>
        </div>
        <div className="form">
          <label>Нэр<input value={name} onChange={(e) => setName(e.target.value)} /></label>

          {existing ? (
            <div className="muted">Нэвтрэх нэр: <strong>{existing.username}</strong> (солигдохгүй)</div>
          ) : (
            <>
              <label>Нэвтрэх нэр (латин, 3-32 тэмдэгт)
                <input value={username} onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))} />
              </label>
              <label>Утас (заавал биш)
                <input value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 8))} />
              </label>
            </>
          )}

          <label>И-мэйл (заавал биш)<input value={email} onChange={(e) => setEmail(e.target.value)} /></label>

          <label>{existing ? 'Шинэ нууц үг (солихгүй бол хоосон орхи)' : 'Нууц үг (дор хаяж 10 тэмдэгт)'}
            <div className="row" style={{ gap: 8 }}>
              <input value={password} onChange={(e) => setPassword(e.target.value)} style={{ flex: 1 }} />
              <button className="sm" type="button" onClick={() => setPassword(randomPassword())}>Санамсаргүй</button>
            </div>
          </label>
          {password && (
            <div className="state" style={{ padding: 8 }}>
              Энэ нууц үгийг одоо хуулж ажилтанд дамжуулна уу. Хадгалсны дараа дахин харагдахгүй.
            </div>
          )}

          <div className="field-label">Эрх</div>
          {self ? (
            <div className="state" style={{ padding: 8 }}>Өөрийнхөө эрхийг өөрчлөх боломжгүй. Өөр супер админаар солиулна.</div>
          ) : (
            <>
              <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
                {PERM_PRESETS.map((p) => (
                  <button key={p.key} className="sm" type="button" onClick={() => setPerms(p.perms)}>{p.label}</button>
                ))}
                <button className="sm" type="button" onClick={() => setPerms([])}>Цэвэрлэх</button>
              </div>
              <label className="row" style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                <input type="checkbox" checked={superAdmin} onChange={(e) => setPerms(e.target.checked ? ['*'] : [])} />
                <strong>Супер админ</strong> <span className="muted">— бүх хэсэг, админ удирдах эрхтэй</span>
              </label>
              {!superAdmin && (
                <div className="kv-grid" style={{ marginTop: 8 }}>
                  {ALL_PERMS.map((k) => (
                    <label key={k} className="row" style={{ flexDirection: 'row', gap: 8 }}>
                      <input type="checkbox" checked={perms.includes(k)} onChange={() => toggle(k)} />
                      {PERMS[k]}
                    </label>
                  ))}
                </div>
              )}
            </>
          )}

          {error && <div className="state error" style={{ padding: 8 }}>{error}</div>}
          <button className="primary" disabled={!valid || saving} onClick={() => void submit()}>
            {saving ? 'Хадгалж байна...' : 'Хадгалах'}
          </button>
        </div>
      </div>
    </div>
  );
}
