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
  vehicleClass: string;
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
  documents?: { type: DocumentType; status: DocumentStatus }[];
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
  commissionPercent: number;
  isActive: boolean;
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
    byDay: { day: string; trips: number; revenue: number }[];
  };
  customers: { frequent: number; casual: number; total: number };
  complaintsOpen: number;
  hotAreas: { lat: number; lng: number; requests: number }[];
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
}

/* ---------------- Жолоочийн санхүү ---------------- */

export type LedgerReason =
  | 'TRIP_COMMISSION'
  | 'TRIP_EARNING'
  | 'TOPUP'
  | 'PAYOUT'
  | 'CANCELLATION_FEE'
  | 'ADJUSTMENT';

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
    tripCount: number;
  };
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
  rejected: DocumentType[];
  complete: boolean;
  pendingCount: number;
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
