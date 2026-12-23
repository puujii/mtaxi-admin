export type Gender = 'MALE' | 'FEMALE';

export interface User {
  id: string;
  phone: string;
  name: string | null;
  role: 'PASSENGER' | 'DRIVER' | 'ADMIN';
  username?: string | null;
  email?: string | null;
  rating: number;
  ratingCount?: number;
  gender?: Gender | null;
  isActive?: boolean;
  createdAt?: string;
  _count?: { trips: number };
  /** Жолооч эрхтэй бол — жолоочийн бүртгэл рүү холбоход */
  driver?: { id: string; status: DriverStatus } | null;
}

export interface Vehicle {
  id: string;
  plateNumber: string;
  make: string;
  model: string;
  year: number;
  color: string;
  seats?: number;
  /** Жолоочийн одоо асаасан үндсэн ангилал (+ extraClasses) — баталгаажсан дотроос */
  vehicleClass: string;
  extraClasses?: string[];
  /** Оператор баталгаажуулсан ангиллууд; хоосон бол машин дуудлага авахгүй */
  approvedClasses?: string[];
  /** Жолоочийн хүссэн ангиллууд; requested − approved = шийдвэр хүлээж буй */
  requestedClasses?: string[];
  isDefault?: boolean;
}

export type DriverStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';

export interface Driver {
  id: string;
  status: DriverStatus;
  availability: 'OFFLINE' | 'ONLINE' | 'ON_TRIP';
  licenseNumber: string;
  licenseExpiry?: string | null;
  registerNumber?: string | null;
  totalTrips: number;
  balance: number;
  creditLimit: number;
  commissionPercent?: number | null;
  tier?: DriverTier;
  lastSeenAt?: string | null;
  createdAt: string;
  user: User;
  vehicles: Vehicle[];
  /** Жагсаалтад: төрөл + төлөв л ирнэ */
  documents?: { type: DocumentType; slot?: string | null; status: DocumentStatus }[];
  /** Сүүлд зөвшөөрсөн гэрээ (хамгийн сүүлийн 1) */
  agreements?: { version: number; acceptedAt: string; phone?: string; ip?: string | null }[];
}

export interface DriverTripRow {
  id: string;
  code: string;
  status: TripStatus;
  finalFare: number | null;
  estimatedFare: number;
  requestedAt: string;
  pickupAddress: string;
  dropoffAddress: string;
}

/** GET /admin/drivers/:id */
export interface DriverDetail extends Driver {
  documents: DriverDocument[];
  trips: DriverTripRow[];
  tripCounts: { completed: number; cancelled: number };
  /** Одоо идэвхтэй гэрээний хувилбар (байхгүй бол null) */
  agreementVersion: number | null;
}

export type TripStatus =
  | 'REQUESTED' | 'ACCEPTED' | 'ARRIVED' | 'IN_PROGRESS'
  | 'COMPLETED' | 'CANCELLED' | 'NO_DRIVERS';

export type PaymentMethod = 'CASH' | 'QPAY' | 'CARD' | 'WALLET' | string;
export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED';

export interface Payment {
  id: string;
  amount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  provider: string | null;
  externalId: string | null;
  paidAt: string | null;
  createdAt: string;
}

export interface Trip {
  id: string;
  code: string;
  status: TripStatus;
  pickupLat: number;
  pickupLng: number;
  pickupAddress: string;
  dropoffLat: number;
  dropoffLng: number;
  dropoffAddress: string;
  vehicleClass: string;
  paymentMethod: PaymentMethod;
  note: string | null;
  passengerCount: number;
  preferences: string[];
  femaleDriverOnly: boolean;
  estimatedDistanceM: number;
  estimatedDurationS: number;
  estimatedFare: number;
  surgeMultiplier: number;
  discount: number;
  finalFare: number | null;
  cancellationFee: number;
  waitingFee: number;
  carriedFee: number;
  /** Гуравдагч системийн төлбөр — эцсийн дүнд орсон */
  systemFee?: number;
  tip: number;
  stops: { lat: number; lng: number; address: string }[] | null;
  preferredDriverId: string | null;
  actualDistanceM: number | null;
  actualDurationS: number | null;
  requestedAt: string;
  acceptedAt: string | null;
  arrivedAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  cancelledBy: 'PASSENGER' | 'DRIVER' | 'SYSTEM' | 'ADMIN' | null;
  cancelReason: string | null;
  passenger: User | null;
  driver: { id: string; user: User } | null;
  vehicle: Vehicle | null;
  payment: Payment | null;
}

export interface TripOffer {
  id: string;
  sentAt: string;
  expiresAt: string;
  accepted: boolean | null;
  respondedAt: string | null;
  distanceM: number;
  driver: { user: { name: string | null; phone: string } };
}

export interface TripPoint {
  lat: number;
  lng: number;
  recordedAt: string;
}

/** GET /admin/trips/:id — жагсаалтын мөр + саналууд + замын цэгүүд */
export interface TripDetail extends Trip {
  offers: TripOffer[];
  track: TripPoint[];
}

/** GET /admin/drivers/online */
export interface OnlineDriver extends Driver {
  currentTrip: { id: string; code: string; status: TripStatus } | null;
  position: {
    lat: number;
    lng: number;
    heading: number;
    updatedAt: string | null;
    /** Сүүлийн 90 секундэд байршил ирсэн эсэх */
    fresh: boolean;
  } | null;
}

export interface Stats {
  users: number;
  drivers: number;
  pendingDrivers: number;
  onlineDrivers: number;
  activeTrips: number;
  todayTrips: number;
  todayCompleted: number;
  todayCancelled: number;
  todayNoDrivers: number;
  todayRevenue: number;
  todayCommission: number;
  pendingQpay: number;
  pendingDocuments: number;
  openComplaints: number;
  newLeads: number;
  newBookings: number;
  /** Орлого татах хүсэлт (шийдээгүй) */
  pendingPayouts?: number;
  /** Ангиллын баталгаажуулалт хүлээж буй машин */
  pendingClassVehicles?: number;
  /** Батлах хүлээж буй тарифын өөрчлөлт */
  pendingTariffRequests?: number;
  /** Сүүлийн 7 хоног (УБ-ын өдрөөр, хуучнаас шинэ рүү; сүүлийнх нь өнөөдөр) */
  week?: { day: string; trips: number; completed: number; cancelled: number; noDrivers: number; revenue: number }[];
}

export interface Tariff {
  id: string;
  vehicleClass: string;
  name: string;
  baseFare: number;
  perKm: number;
  perMinute: number;
  minimumFare: number;
  cancellationFee: number;
  freeCancelSec: number;
  freeWaitingMin: number;
  waitingPerMinute: number;
  driverCancelPenalty: number;
  /** Гуравдагч системийн төлбөр (₮) — аялал бүрд нэмэгдэнэ */
  systemFee: number;
  commissionPercent: number;
  isActive: boolean;
}

/** Тарифын өөрчлөлтийн хүсэлт — хоёр шатны баталгаа (сервер `tariff-requests.service.ts`) */
export interface TariffChangeRequest {
  id: string;
  vehicleClass: string;
  /** Өөрчлөх талбар → шинэ утга */
  changes: Record<string, number | boolean>;
  /** Ижил түлхүүрүүдийн хуучин утга */
  before: Record<string, number | boolean>;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  /** Батлах эрхтэй хүн хүсэлтгүйгээр шууд өөрчилсөн */
  direct: boolean;
  note: string | null;
  requestedById: string;
  requestedByName: string;
  decidedById: string | null;
  decidedByName: string | null;
  decisionNote: string | null;
  decidedAt: string | null;
  createdAt: string;
}

export interface TariffRequestList {
  pending: TariffChangeRequest[];
  history: TariffChangeRequest[];
  /** Энэ админ батлах / шууд өөрчлөх эрхтэй юу */
  canApprove: boolean;
  me: string;
}

export type DriverTier = 'SILVER' | 'PLATINUM' | 'DIAMOND';

export interface TierRule {
  tier: DriverTier;
  minTrips: number;
  minRating: number;
  commissionPercent: number | null;
}

export interface AdminVehicle extends Vehicle {
  extraClasses: string[];
  isActive: boolean;
  createdAt: string;
  driver: { id: string; status: DriverStatus; availability: string; user: { name: string | null; phone: string } };
  _count: { trips: number };
}

export type ComplaintType = 'RATING' | 'LOST_ITEM' | 'CANCEL' | 'OTHER';

export interface Complaint {
  id: string;
  type: ComplaintType;
  status: 'OPEN' | 'RESOLVED';
  tripId: string | null;
  tripCode: string | null;
  text: string;
  resolution: string | null;
  createdAt: string;
  resolvedAt: string | null;
  author: { id: string; name: string | null; phone: string; role: string };
  target: { id: string; name: string | null; phone: string; role: string; driver: { id: string } | null } | null;
}

/** Аппын хувилбарын шаардлага (апп × платформ) — `/admin/app-versions` */
export interface AppVersionRule {
  app: 'passenger' | 'driver';
  platform: 'android' | 'ios';
  minBuild: number;
  latestBuild: number;
  /** Хүчинтэй холбоос (хадгалсан эсвэл анхдагч) */
  storeUrl: string | null;
  defaultStoreUrl: string | null;
  /** Админы гараар оруулсан холбоос — хоосон бол анхдагчийг хэрэглэнэ */
  customStoreUrl: string | null;
  message: string | null;
  updatedAt: string | null;
}

export interface ContentItem {
  key: string;
  label: string;
  title: string;
  body: string;
  imageUrl: string | null;
  updatedAt: string | null;
}

export interface Audience {
  role: 'ALL' | 'PASSENGER' | 'DRIVER';
  segment: 'ALL' | 'NEW' | 'INACTIVE' | 'FREQUENT';
  userIds?: string[];
}

export interface Campaign {
  id: string;
  title: string;
  body: string;
  audience: Audience;
  /** Дарахад нээгдэх дэлгэц г.м. — аппын мэдэгдлийн хайрцгийн мөрүүдэд хуулагдана */
  data?: { target?: string } | null;
  recipients: number;
  sent: number;
  createdAt: string;
}

export interface Analytics {
  days: number;
  vehicles: {
    byClass: { vehicleClass: string; count: number }[];
    onlineByClass: { vehicleClass: string; count: number }[];
    engagedByClass: { vehicleClass: string; count: number }[];
  };
  drivers: {
    inactive14d: number;
    acceptance: { driverId: string; name: string | null; phone: string; rating: number; tier: DriverTier; totalTrips: number; accepted: number; rejected: number; ignored: number }[];
  };
  trips: {
    byClass: { vehicleClass: string; status: TripStatus; count: number }[];
    cancellations: { by: string | null; count: number }[];
    byHour: { hour: number; trips: number }[];
    /** УБ-ын хуанлийн өдөр бүр (дуудлагагүй өдөр 0-ээр) */
    byDay: { day: string; trips: number; completed: number; cancelled: number; noDrivers: number; revenue: number }[];
    totals: { requests: number; completed: number; cancelled: number; noDrivers: number; revenue: number; prev: { requests: number; completed: number; revenue: number } };
  };
  customers: { frequent: number; casual: number; total: number };
  complaintsOpen: number;
  hotAreas: { lat: number; lng: number; requests: number; address: string | null }[];
  hotZonesNow: { lat: number; lng: number; radiusM: number; count: number; source: 'auto' | 'manual'; multiplier: number; name?: string }[];
}

export interface Feedback {
  id: string;
  score: number;
  comment: string | null;
  tags: string[];
  createdAt: string;
  author: { name: string | null; phone: string; role?: string };
  trip: { code: string };
}

export interface SurgeZone {
  id: string;
  name: string;
  centerLat: number;
  centerLng: number;
  radiusM: number;
  multiplier: number;
  isActive: boolean;
}

export interface Paged<T> {
  items: T[];
  total: number;
  /** Тээврийн хэрэгсэл: ангиллын баталгаажуулалт хүлээж буй машины тоо */
  pendingClasses?: number;
  /** Аялал: төлөвөөс бусад шүүлтүүрт таарах аяллын төлөв тус бүрийн тоо ба дууссаны орлого */
  summary?: { all: number; byStatus: Record<string, number>; byType?: Record<string, number>; revenue?: number; online?: number; blocked?: number };
}

/* ---------------- Жолоочийн санхүү ---------------- */

export type LedgerReason =
  | 'TRIP_COMMISSION'
  | 'TRIP_EARNING'
  | 'TOPUP'
  | 'PAYOUT'
  | 'CANCELLATION_FEE'
  | 'ADJUSTMENT'
  | 'REFERRAL_BONUS'
  | 'QUEST_BONUS';

export interface LedgerEntry {
  id: string;
  amount: number;
  balanceAfter: number;
  reason: LedgerReason;
  tripId: string | null;
  note: string | null;
  createdById: string | null;
  createdAt: string;
}

export interface DriverLedger {
  driver: {
    id: string;
    balance: number;
    creditLimit: number;
    /** Жолоочийн бүртгүүлсэн банкны данс (орлого шилжүүлэхэд) — бүртгээгүй бол null */
    bankName?: string | null;
    bankAccount?: string | null;
    bankAccountName?: string | null;
    user: { phone: string; name: string | null };
  };
  entries: LedgerEntry[];
  nextCursor: string | null;
  /** Кэшлэгдсэн үлдэгдэл дэвтэртэй таарч байгаа эсэх */
  reconciliation: { cached: number; ledgerSum: number; ok: boolean };
}

export interface SettlementRow {
  driverId: string;
  phone: string;
  name: string | null;
  commission: number;
  earning: number;
  topup: number;
  payout: number;
  balance: number;
  creditLimit: number;
  bankName?: string | null;
  bankAccount?: string | null;
  bankAccountName?: string | null;
}

export interface Settlement {
  from: string;
  to: string;
  drivers: SettlementRow[];
  totals: {
    commission: number;
    earning: number;
    topup: number;
    payout: number;
    /** Аялалын нийт үнийн дүн, төлбөрийн аргаас үл хамааран */
    gross: number;
    /** Платформын нийт шимтгэлийн орлого (бэлэн + цахим хамт) */
    commissionIncome: number;
    /** Үүнээс: аяллын үнэд нэмэгдэж авсан өмнөх цуцлалтын хураамж */
    carriedFees?: number;
    /** Үүнээс: гуравдагч системийн төлбөр */
    systemFees?: number;
    tripCount: number;
  };
  /** Одоогийн байдал, хугацаанаас үл хамаарна (бүх жолооч) */
  now?: { receivable: number; debtors: number; payable: number; creditors: number; blocked: number };
}

/* ---------------- Урамшуулал ---------------- */

export interface PromoRow {
  id: string;
  code: string;
  type: 'PERCENT' | 'FIXED';
  value: number;
  isActive: boolean;
  isReferral: boolean;
  uses: number;
  maxUses: number;
  spent: number;
  endsAt: string | null;
}

export interface PromoReport {
  codes: PromoRow[];
  totalSpent: number;
}

/* ---------------- Жолоочийн баримт бичиг ---------------- */

export type DocumentType =
  | 'DRIVER_LICENSE'
  | 'VEHICLE_CERTIFICATE'
  | 'INSURANCE'
  | 'VEHICLE_PHOTO';

export type DocumentStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface DriverDocument {
  id: string;
  type: DocumentType;
  /** Тал/өнцөг: FRONT, BACK, LEFT, RIGHT, INTERIOR_FRONT, INTERIOR_BACK; даатгалд null */
  slot?: string | null;
  status: DocumentStatus;
  mimeType: string;
  sizeBytes: number;
  expiresAt: string | null;
  rejectReason: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface PendingDocument extends DriverDocument {
  driverId: string;
  driver: {
    id: string;
    status: string;
    licenseNumber: string;
    user: { phone: string; name: string | null };
  };
}

export interface DriverDocuments {
  documents: DriverDocument[];
  missing: DocumentType[];
  missingSlots?: { type: DocumentType; slot: string | null }[];
  rejected: DocumentType[];
  requiredSlots?: { type: DocumentType; slot: string | null }[];
  complete: boolean;
  pendingCount: number;
}

/** GET /admin/documents/by-driver — нэг жолоочийн бүх баримт нэг мөрөөр */
export interface DocumentGroup {
  driver: {
    id: string;
    status: DriverStatus;
    licenseNumber: string;
    createdAt: string;
    user: { phone: string; name: string | null };
    vehicles: { plateNumber: string; make: string; model: string; vehicleClass: string }[];
  };
  documents: DriverDocument[];
  /** Шүүлтэд таарсан баримтын тоо */
  matched: number;
  latestAt: string | null;
  pendingCount: number;
  approvedCount: number;
  rejectedCount: number;
  missingSlots: { type: DocumentType; slot: string | null }[];
  complete: boolean;
}

/* ---------------- Тайлан ---------------- */

export type ReportKind = 'period' | 'drivers' | 'classes' | 'payments' | 'cancellations' | 'passengers' | 'hours' | 'complaints';

export interface ReportBase<T> {
  kind: ReportKind;
  from: string;
  to: string;
  group: 'day' | 'week' | 'month';
  items: T[];
  totals: Record<string, number | null>;
}

export interface PeriodRow {
  period: string; requested: number; completed: number; cancelled: number; noDrivers: number; completionRate: number;
  revenue: number; commission: number; avgFare: number; distanceKm: number; waitingFee: number; tips: number; passengers: number;
}
export interface DriverReportRow {
  driverId: string; name: string | null; phone: string; tier: DriverTier; status: DriverStatus;
  completed: number; cancelledByDriver: number; revenue: number; avgFare: number; commission: number; earning: number; tips: number;
  distanceKm: number; offers: number; acceptRate: number | null; rating: number | null; ratingCount: number; onlineHours: number; tripsPerHour: number | null;
}
export interface ClassReportRow {
  vehicleClass: string; vehicles: number; requested: number; completed: number; cancelled: number; noDrivers: number; completionRate: number;
  revenue: number; avgFare: number; avgDistanceKm: number; avgDurationMin: number; surgeTrips: number; tripsPerVehicle: number;
}
export interface PaymentReportRow {
  method: string; trips: number; amount: number; share: number; paid: number; paidAmount: number; pending: number; pendingAmount: number; failed: number; refunded: number;
}
export interface CancellationReport extends ReportBase<{ by: string; reason: string; count: number; share: number }> {
  byWho: { by: string; count: number; fee: number }[];
  byStage: { stage: string; count: number }[];
  feesCollected: number;
}
export interface PassengerReportRow {
  userId: string; name: string | null; phone: string; registeredAt: string; isNew: boolean; completed: number; cancelled: number;
  spent: number; avgFare: number; discount: number; firstTripAt: string | null; lastTripAt: string | null;
}
export interface HoursReport extends ReportBase<{ dow: number; hour: number; requested: number; completed: number; noDrivers: number }> {
  matrix: { dow: number; hours: { requested: number; completed: number; noDrivers: number }[] }[];
  byHour: { hour: number; requested: number; completed: number; noDrivers: number }[];
  byDow: { dow: number; requested: number; completed: number; noDrivers: number }[];
}
export interface ComplaintsReport extends ReportBase<{ type: string; total: number; open: number; resolved: number }> {
  drivers: { driverId: string; name: string | null; phone: string; count: number; open: number }[];
}

/* ---- Вэбсайт ---- */
export interface SiteSettings {
  hero: { tag: string; title: string; lead: string };
  stores: { passengerIos: string; passengerAndroid: string; driverIos: string; driverAndroid: string };
  contact: { phone: string; email: string; address: string; facebook: string; instagram: string };
  prices: { economy: number; comfort: number; van: number; distanceKm: number; durationMin: number };
  announcement: { enabled: boolean; text: string };
  leads: { enabled: boolean };
}
export interface WebsiteLead {
  id: string;
  type: 'DRIVER' | 'PARTNER' | 'PASSENGER' | 'OTHER';
  name: string;
  phone: string;
  message: string | null;
  status: 'NEW' | 'CONTACTED' | 'CLOSED';
  note: string | null;
  createdAt: string;
}

export interface WebFleet {
  id: string; key: string; name: string; models: string; description: string;
  seats: number; luggage: number;
  baseFare: number; perKm: number; perMinute: number; minimumFare: number; hourlyRate: number; airportFare: number;
  imageUrl: string | null; sortOrder: number; isActive: boolean;
}
export interface WebBooking {
  id: string; code: string; fleetId: string | null; fleet: { name: string; key: string } | null;
  pickup: string; dropoff: string; scheduledAt: string | null; passengers: number;
  name: string; phone: string; note: string | null; quotedFrom: number | null;
  status: 'NEW' | 'CONFIRMED' | 'ASSIGNED' | 'DONE' | 'CANCELLED';
  adminNote: string | null; createdAt: string;
}

/** Нэвтэрсэн админы өөрийн мэдээлэл — цэс, үйлдлийг энэ эрхээр шийднэ */
export interface AdminMe {
  id: string;
  username: string | null;
  name: string | null;
  phone: string;
  email: string | null;
  adminPerms: string[];
  isSuper: boolean;
  isActive: boolean;
}

export interface AdminUser extends AdminMe {
  createdAt: string;
  lockedUntil: string | null;
}

/** Жолоочийн орлого татах хүсэлт */
export interface PayoutRequest {
  id: string;
  driverId: string;
  amount: number;
  status: 'PENDING' | 'PAID' | 'REJECTED';
  bankName: string;
  bankAccount: string;
  accountName: string;
  note: string | null;
  processedAt: string | null;
  createdAt: string;
  driver?: { id: string; user: { name: string | null; phone: string } };
}

/* ---------------- Жолоочийн урамшуулал (quest) ---------------- */

export interface QuestMilestone { trips: number; bonus: number }

export interface Quest {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  milestones: QuestMilestone[];
  minAcceptanceRate: number | null;
  minCompletionRate: number | null;
  vehicleClasses: string[];
  tiers: string[];
  seriesKey: string | null;
  isActive: boolean;
  settledAt: string | null;
  createdAt: string;
  state: 'UPCOMING' | 'ACTIVE' | 'ENDED';
  participants: number;
  received: number;
  paid: number;
  /** Явагдаж буй үед: цонхонд аялал дуусгасан жолоочийн тоо (тооцооны мөр хараахан байхгүй) */
  liveDrivers: number | null;
}

export interface QuestSummary {
  /** Өдөр бүрийн цувралыг нэг гэж тоолсон тоо — жагсаалтын мөртэй таарна */
  groups: { all: number; UPCOMING: number; ACTIVE: number; ENDED: number };
  participants: number;
  received: number;
  paid: number;
  awaitingSettlement: number;
  nextStartsAt: string | null;
}

export interface QuestRow {
  driver: { id: string; tier: string; user: { name: string | null; phone: string } };
  trips: number;
  acceptanceRate: number | null;
  completionRate: number | null;
  bonus: number;
  status: 'RECEIVED' | 'NOT_MET' | null;
  reason: string | null;
}

export type QuestDetail = Omit<Quest, 'participants' | 'received' | 'paid' | 'liveDrivers'> & { rows: QuestRow[] };

/** Админ самбарын үйлдлийн бүртгэлийн нэг мөр (backend `AdminAuditLog`) */
export interface AuditLog {
  id: string;
  adminId: string | null;
  username: string;
  name: string | null;
  action: string;
  label: string;
  /** Эрхийн түлхүүр (`drivers`, `finance`, …) эсвэл `auth` */
  section: string;
  method: string;
  path: string;
  target: string | null;
  targetId: string | null;
  detail: Record<string, unknown> | null;
  status: number;
  ok: boolean;
  ip: string | null;
  userAgent: string | null;
  createdAt: string;
}

export interface AuditList {
  items: AuditLog[];
  total: number;
  counts: { all: number; auth: number; action: number; failed: number };
  summary: { todayLogins: number; todayActions: number; failedLogins7d: number; denied7d: number };
  admins: Array<{ id: string; username: string | null; name: string | null }>;
  sections: Array<{ key: string; label: string }>;
}
