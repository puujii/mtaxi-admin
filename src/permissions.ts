/**
 * Админ самбарын эрхүүд — `backend/src/modules/admin/permissions.ts`-тэй
 * **гар нийлсэн** байх ёстой. Нэгийг өөрчилвөл нөгөөг заавал засна.
 *
 * Эрх нь цэсний нэг хэсгийг нээнэ. `*` = супер админ, бүх эрх.
 */
export const PERMS = {
  drivers: 'Жолооч',
  vehicles: 'Тээврийн хэрэгсэл',
  trips: 'Аялал',
  users: 'Хэрэглэгч',
  complaints: 'Гомдол',
  documents: 'Баримт бичиг',
  agreements: 'Гэрээ',
  finance: 'Санхүү',
  promo: 'Урамшуулал',
  tariffs: 'Тариф',
  // Тарифын өөрчлөлтийг батлах, шууд өөрчлөх (хоёр шатны баталгаа). «Тариф» хуудсыг ч нээнэ.
  tariff_approve: 'Тариф батлах',
  analytics: 'Тайлан',
  notifications: 'Мэдэгдэл',
  content: 'Контент',
  website: 'Вэбсайт',
  admins: 'Админ хэрэглэгч',
} as const;

export type PermKey = keyof typeof PERMS;
export const ALL_PERMS = Object.keys(PERMS) as PermKey[];

export const hasPerm = (perms: string[] | undefined, need: PermKey) =>
  Boolean(perms?.includes('*') || perms?.includes(need) || (need === 'tariffs' && perms?.includes('tariff_approve')));

export const isSuper = (perms: string[] | undefined) => Boolean(perms?.includes('*'));

/** Цэсний бүлгүүд — 16 холбоосыг нэг урт жагсаалтаар харуулахгүй */
export type NavGroup = 'Ажиллагаа' | 'Хяналт' | 'Санхүү' | 'Контент' | 'Систем';

/** Хажуугийн цэс. `perm: null` = бүх админд харагдана. */
export const NAV: Array<{
  to: string;
  label: string;
  perm: PermKey | null;
  group: NavGroup;
  count?: 'activeTrips' | 'pendingDrivers' | 'openComplaints' | 'pendingDocuments' | 'pendingQpay' | 'pendingTariffRequests' | 'site';
}> = [
  { to: '/', label: 'Хяналтын самбар', perm: null, group: 'Ажиллагаа', count: 'activeTrips' },
  { to: '/trips', label: 'Аялал', perm: 'trips', group: 'Ажиллагаа' },
  { to: '/drivers', label: 'Жолооч', perm: 'drivers', group: 'Ажиллагаа', count: 'pendingDrivers' },
  { to: '/vehicles', label: 'Тээврийн хэрэгсэл', perm: 'vehicles', group: 'Ажиллагаа' },
  { to: '/users', label: 'Хэрэглэгч', perm: 'users', group: 'Ажиллагаа' },

  { to: '/complaints', label: 'Гомдол', perm: 'complaints', group: 'Хяналт', count: 'openComplaints' },
  { to: '/documents', label: 'Баримт бичиг', perm: 'documents', group: 'Хяналт', count: 'pendingDocuments' },
  { to: '/agreements', label: 'Гэрээ', perm: 'agreements', group: 'Хяналт' },

  { to: '/finance', label: 'Санхүү', perm: 'finance', group: 'Санхүү', count: 'pendingQpay' },
  { to: '/tariffs', label: 'Тариф', perm: 'tariffs', group: 'Санхүү', count: 'pendingTariffRequests' },
  { to: '/promo', label: 'Хөнгөлөлтийн код', perm: 'promo', group: 'Санхүү' },
  { to: '/quests', label: 'Жолоочийн урамшуулал', perm: 'promo', group: 'Санхүү' },
  { to: '/analytics', label: 'Тайлан', perm: 'analytics', group: 'Санхүү' },

  { to: '/notifications', label: 'Мэдэгдэл', perm: 'notifications', group: 'Контент' },
  { to: '/content', label: 'Контент', perm: 'content', group: 'Контент' },
  { to: '/website', label: 'Вэбсайт', perm: 'website', group: 'Контент', count: 'site' },

  { to: '/admins', label: 'Админ хэрэглэгч', perm: 'admins', group: 'Систем' },
  { to: '/audit', label: 'Үйлдлийн лог', perm: 'admins', group: 'Систем' },
  // Доод хувилбарыг буруу тавибал бүх хэрэглэгч түгжигдэх тул зөвхөн админ удирдах эрхтэй хүнд
  { to: '/app-versions', label: 'Аппын хувилбар', perm: 'admins', group: 'Систем' },
];

export const PERM_PRESETS: Array<{ key: string; label: string; perms: string[] }> = [
  { key: 'super', label: 'Супер админ (бүх эрх)', perms: ['*'] },
  { key: 'manager', label: 'Менежер', perms: ['drivers', 'vehicles', 'trips', 'users', 'complaints', 'documents', 'agreements', 'notifications', 'analytics'] },
  { key: 'operator', label: 'Оператор', perms: ['trips', 'complaints', 'users', 'drivers'] },
  { key: 'finance', label: 'Санхүү', perms: ['finance', 'analytics', 'tariffs', 'promo'] },
  { key: 'content', label: 'Маркетинг', perms: ['content', 'website', 'notifications', 'promo'] },
];

/** Эрхийн жагсаалтыг хүний уншихаар */
export function permsLabel(perms: string[] | undefined): string {
  if (isSuper(perms)) return 'Бүх эрх';
  if (!perms?.length) return 'Эрхгүй';
  return perms.map((p) => PERMS[p as PermKey] ?? p).join(', ');
}
