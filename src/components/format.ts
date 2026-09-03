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

export const vehicleClassLabel: Record<string, string> = {
  ECONOMY: 'Энгийн',
  COMFORT: 'Тансаг',
  VAN: 'Вэн',
};

export const badgeTone = (status: string): string => {
  if (['APPROVED', 'COMPLETED', 'ONLINE'].includes(status)) return 'green';
  if (['PENDING', 'REQUESTED', 'ACCEPTED', 'ARRIVED', 'IN_PROGRESS', 'ON_TRIP'].includes(status)) return 'amber';
  if (['REJECTED', 'SUSPENDED', 'CANCELLED'].includes(status)) return 'red';
  return 'gray';
};

export const ledgerReasonLabel: Record<string, string> = {
  TRIP_COMMISSION: 'Аялалын комисс',
  TRIP_EARNING: 'Аялалын орлого',
  TOPUP: 'Данс цэнэглэсэн',
  PAYOUT: 'Мөнгө шилжүүлсэн',
  CANCELLATION_FEE: 'Цуцлалтын хураамж',
  ADJUSTMENT: 'Операторын засвар',
};

/** Огноог оролтын талбарт тохирох хэлбэрээр (YYYY-MM-DD) */
export const dateInput = (d: Date) => d.toISOString().slice(0, 10);

/** Тэмдэгтэй дүн: +5,000₮ / −640₮ */
export const signedMnt = (n: number) =>
  `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toLocaleString('en-US')}₮`;

export const documentTypeLabel: Record<string, string> = {
  DRIVER_LICENSE: 'Жолоочийн үнэмлэх',
  VEHICLE_CERTIFICATE: 'Тээврийн хэрэгслийн гэрчилгээ',
  INSURANCE: 'Хариуцлагын даатгал',
  VEHICLE_PHOTO: 'Машины зураг',
};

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
