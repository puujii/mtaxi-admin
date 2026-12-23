export const mnt = (n: number | null | undefined) =>
  // `n || 0` нь сөрөг тэгийг (−0) энгийн тэг болгоно — "−0₮" гэж харагдахгүй
  n == null ? '-' : `${(n || 0).toLocaleString('en-US')}₮`;

export const km = (m: number | null | undefined) =>
  m == null ? '-' : m < 1000 ? `${m} м` : `${(m / 1000).toFixed(1)} км`;

export const dt = (iso: string | null | undefined) => {
  if (!iso) return '-';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const phone = (p: string) => (p.length === 8 ? `${p.slice(0, 4)}-${p.slice(4)}` : p);

export const driverStatusLabel: Record<string, string> = {
  PENDING: 'Хянагдаж буй',
  APPROVED: 'Баталгаажсан',
  REJECTED: 'Татгалзсан',
  SUSPENDED: 'Түдгэлзүүлсэн',
};

export const tripStatusLabel: Record<string, string> = {
  REQUESTED: 'Жолооч хайж буй',
  ACCEPTED: 'Жолооч хүлээж авсан',
  ARRIVED: 'Жолооч ирсэн',
  IN_PROGRESS: 'Аялж байна',
  COMPLETED: 'Дууссан',
  CANCELLED: 'Цуцлагдсан',
  NO_DRIVERS: 'Жолооч олдоогүй',
};

/**
 * Унааны ангиллууд, хямдаас үнэтэй рүү — серверийн `backend/src/config/vehicle-classes.ts`-тэй
 * гар нийлсэн байна (ангилал нэмэх/нэр солиход хоёуланг засна).
 */
export const VEHICLE_CLASSES = ['ECONOMY', 'EV', 'COMFORT', 'SUV', 'VAN', 'LUXURY'] as const;

export const vehicleClassLabel: Record<string, string> = {
  ECONOMY: 'Даага',
  EV: 'Ногоон морь',
  COMFORT: 'Хязаалан',
  SUV: 'Соёолон',
  VAN: 'Их морь',
  LUXURY: 'Азарга',
};

export const badgeTone = (status: string): string => {
  if (['APPROVED', 'COMPLETED', 'ONLINE', 'PAID'].includes(status)) return 'green';
  if (['PENDING', 'REQUESTED', 'ACCEPTED', 'ARRIVED', 'IN_PROGRESS', 'ON_TRIP'].includes(status)) return 'amber';
  if (['REJECTED', 'SUSPENDED', 'CANCELLED', 'FAILED'].includes(status)) return 'red';
  return 'gray';
};

export const paymentMethodLabel: Record<string, string> = {
  CASH: 'Бэлэн',
  QPAY: 'QPay',
  CARD: 'Карт',
  WALLET: 'Хэтэвч',
};

export const paymentStatusLabel: Record<string, string> = {
  PENDING: 'Хүлээгдэж буй',
  PAID: 'Төлсөн',
  FAILED: 'Амжилтгүй',
  REFUNDED: 'Буцаасан',
};

export const cancelledByLabel: Record<string, string> = {
  PASSENGER: 'Зорчигч цуцалсан',
  DRIVER: 'Жолооч цуцалсан',
  SYSTEM: 'Систем цуцалсан',
  ADMIN: 'Оператор цуцалсан',
};

/** trips.schema.ts дэх PREFERENCE_KEYS-тэй нийцнэ */
export const preferenceLabel: Record<string, string> = {
  QUIET: 'Тайван жолоо',
  HURRY: 'Яарч байна',
  AC: 'Агааржуулагч',
  WAITING_OUT: 'Гадаа хүлээж байна',
  PHONE_CHARGE: 'Утас цэнэглэх',
  LUGGAGE: 'Ачаатай',
  CHILD_SEAT: 'Хүүхдийн суудал',
  PET: 'Амьтантай',
};

/** Секундийг "1 ц 05 мин" / "12 мин" хэлбэрт */
export const dur = (s: number | null | undefined) => {
  if (s == null) return '-';
  if (s < 60) return `${s} сек`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} мин`;
  return `${Math.floor(m / 60)} ц ${String(m % 60).padStart(2, '0')} мин`;
};

/** Хэр удаан өмнө: "яг одоо" / "3 мин өмнө" / "2 ц өмнө" */
export const ago = (iso: string | null | undefined) => {
  if (!iso) return '-';
  const sec = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (sec < 45) return 'яг одоо';
  if (sec < 3600) return `${Math.round(sec / 60)} мин өмнө`;
  if (sec < 86400) return `${Math.round(sec / 3600)} ц өмнө`;
  return `${Math.round(sec / 86400)} өдрийн өмнө`;
};

/** Хоёр огнооны хоорондох хугацаа (секунд) */
export const between = (a: string | null | undefined, b: string | null | undefined) =>
  a && b ? Math.round((new Date(b).getTime() - new Date(a).getTime()) / 1000) : null;

export const ledgerReasonLabel: Record<string, string> = {
  TRIP_COMMISSION: 'Аялалын шимтгэл',
  TRIP_EARNING: 'Аялалын орлого',
  TOPUP: 'Данс цэнэглэсэн',
  PAYOUT: 'Мөнгө шилжүүлсэн',
  CANCELLATION_FEE: 'Цуцлалтын хураамж',
  ADJUSTMENT: 'Операторын засвар',
  REFERRAL_BONUS: 'Найз урих урамшуулал',
  QUEST_BONUS: 'Жолоочийн урамшуулал',
};

/** Огноог оролтын талбарт тохирох хэлбэрээр (YYYY-MM-DD) — орон нутгийн өдрөөр (UTC биш:
 *  УБ-д өглөө 08:00-оос өмнө toISOString өмнөх өдрийг өгдөг байсан) */
export const dateInput = (d: Date) => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** Зөвхөн өдөр: 2026.11.04 */
export const day = (iso: string | null | undefined) => (iso ? dt(iso).slice(0, 10) : '-');

export const weekdayLabel = ['Да', 'Мя', 'Лх', 'Пү', 'Ба', 'Бя', 'Ня'];

/** Тэмдэгтэй дүн: +5,000₮ / −640₮ */
export const signedMnt = (n: number) =>
  `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toLocaleString('en-US')}₮`;

export const documentTypeLabel: Record<string, string> = {
  DRIVER_LICENSE: 'Жолоочийн үнэмлэх',
  VEHICLE_CERTIFICATE: 'Тээврийн хэрэгслийн гэрчилгээ',
  INSURANCE: 'Хариуцлагын даатгал',
  VEHICLE_PHOTO: 'Машины зураг',
};

export const documentSlotLabel: Record<string, string> = {
  FRONT: 'урд тал',
  BACK: 'ар тал',
  LEFT: 'зүүн тал',
  RIGHT: 'баруун тал',
  INTERIOR_FRONT: 'салон (урд)',
  INTERIOR_BACK: 'салон (хойд)',
};

/** "Жолоочийн үнэмлэх · ар тал" */
export const documentLabel = (d: { type: string; slot?: string | null }) =>
  `${documentTypeLabel[d.type] ?? d.type}${d.slot ? ` · ${documentSlotLabel[d.slot] ?? d.slot}` : ''}`;

export const documentStatusLabel: Record<string, string> = {
  PENDING: 'Хянагдаж буй',
  APPROVED: 'Батлагдсан',
  REJECTED: 'Татгалзсан',
};

/** Файлын хэмжээг хүнд ойлгомжтой болгоно */
export const fileSize = (bytes: number) => {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} КБ`;
  return `${(bytes / 1024 / 1024).toFixed(1)} МБ`;
};

export const genderLabel: Record<string, string> = {
  MALE: 'Эрэгтэй',
  FEMALE: 'Эмэгтэй',
};

export const roleLabel: Record<string, string> = {
  PASSENGER: 'Зорчигч',
  DRIVER: 'Жолооч',
  ADMIN: 'Админ',
};

/** Хүснэгтийг CSV болгож татуулна (Excel-д нээхэд UTF-8 BOM хэрэгтэй) */
export const downloadCsv = (filename: string, header: string[], rows: (string | number | null | undefined)[][]) => {
  const esc = (v: string | number | null | undefined) => {
    const str = v == null ? '' : String(v);
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const csv = [header, ...rows].map((r) => r.map(esc).join(',')).join('\n');
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};

export const tierLabel: Record<string, string> = {
  SILVER: 'Мөнгө',
  PLATINUM: 'Платинум',
  DIAMOND: 'Алмаз',
};

export const complaintTypeLabel: Record<string, string> = {
  RATING: 'Муу үнэлгээ',
  LOST_ITEM: 'Мартсан эд зүйл',
  CANCEL: 'Цуцлалт',
  OTHER: 'Бусад',
};

export const segmentLabel: Record<string, string> = {
  ALL: 'Бүгд',
  NEW: 'Шинэ (30 хоног)',
  INACTIVE: 'Идэвхгүй (30 хоног аялалгүй)',
  FREQUENT: 'Байнгын (30 хоногт 4+)',
};

export const ratingTagLabel: Record<string, string> = {
  CLEAN_CAR: 'Цэвэрхэн машин',
  FRIENDLY: 'Эелдэг',
  GOOD_NAVIGATION: 'Замаа сайн мэднэ',
  SAFE_DRIVING: 'Аюулгүй жолоодлого',
  GREAT_SERVICE: 'Үйлчилгээ сайн',
};
