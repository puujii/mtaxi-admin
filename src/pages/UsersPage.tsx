import { useState } from 'react';
import { api } from '../api/client';
import { useAsync } from '../api/hooks';
import type { Paged, User } from '../api/types';
import { AsyncState, Badge, Pager } from '../components/ui';
import { dt, phone } from '../components/format';

const TAKE = 25;

const roleLabel: Record<string, string> = {
  PASSENGER: 'Зорчигч',
  DRIVER: 'Жолооч',
  ADMIN: 'Админ',
};

export default function UsersPage() {
  const [query, setQuery] = useState('');
  const [skip, setSkip] = useState(0);
  const [saving, setSaving] = useState<string | null>(null);

  const users = useAsync(
    () => api.get<Paged<User>>('/admin/users', { q: query || undefined, take: TAKE, skip }),
    [query, skip],
  );

  const toggleActive = async (id: string, isActive: boolean) => {
    setSaving(id);
    try {
      await api.patch(`/admin/users/${id}/active`, { isActive });
      await users.reload();
    } finally {
      setSaving(null);
    }
  };

  return (
    <>
      <h1 className="page-title">Хэрэглэгч</h1>
      <p className="page-sub">Бүртгэлтэй хэрэглэгчид</p>

      <div className="toolbar">
        <input
          placeholder="Нэр эсвэл утас..."
          value={query}
          onChange={(e) => { setQuery(e.target.value); setSkip(0); }}
        />
        <div className="spacer" />
        <button onClick={() => void users.reload()}>Шинэчлэх</button>
      </div>

      <AsyncState
        loading={users.loading}
        error={users.error}
        empty={users.data?.items.length === 0}
        emptyText="Хэрэглэгч олдсонгүй"
      >
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Нэр</th>
                <th>Утас</th>
                <th>Эрх</th>
                <th>Үнэлгээ</th>
                <th>Аялал</th>
                <th>Бүртгүүлсэн</th>
                <th>Төлөв</th>
                <th>Үйлдэл</th>
              </tr>
            </thead>
            <tbody>
              {users.data?.items.map((u) => (
                <tr key={u.id}>
                  <td><strong>{u.name ?? 'Нэргүй'}</strong></td>
                  <td className="nowrap">{phone(u.phone)}</td>
                  <td className="muted">{roleLabel[u.role] ?? u.role}</td>
                  <td>⭐ {u.rating.toFixed(1)}</td>
                  <td>{u._count?.trips ?? 0}</td>
                  <td className="nowrap muted">{dt(u.createdAt)}</td>
                  <td>
                    <Badge status={u.isActive ? 'APPROVED' : 'SUSPENDED'} label={u.isActive ? 'Идэвхтэй' : 'Хаагдсан'} />
                  </td>
                  <td>
                    <button
                      className={u.isActive ? 'danger sm' : 'sm'}
                      disabled={saving === u.id || u.role === 'ADMIN'}
                      onClick={() => toggleActive(u.id, !u.isActive)}
                    >
                      {u.isActive ? 'Хаах' : 'Нээх'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager skip={skip} take={TAKE} total={users.data?.total ?? 0} onChange={setSkip} />
      </AsyncState>
    </>
  );
}
