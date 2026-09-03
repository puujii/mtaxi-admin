export interface User {
  id: string;
  phone: string;
  name: string | null;
  role: 'PASSENGER' | 'DRIVER' | 'ADMIN';
  rating: number;
  isActive?: boolean;
  createdAt?: string;
  _count?: { trips: number };
}

export interface Vehicle {
  id: string;
  plateNumber: string;
  make: string;
  model: string;
  year: number;
  color: string;
  vehicleClass: string;
}

export type DriverStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';

export interface Driver {
  id: string;
  status: DriverStatus;
  availability: 'OFFLINE' | 'ONLINE' | 'ON_TRIP';
  licenseNumber: string;
  totalTrips: number;
  createdAt: string;
  user: User;
  vehicles: Vehicle[];
}

export type TripStatus =
  | 'REQUESTED' | 'ACCEPTED' | 'ARRIVED' | 'IN_PROGRESS'
  | 'COMPLETED' | 'CANCELLED' | 'NO_DRIVERS';

export interface Trip {
  id: string;
  code: string;
  status: TripStatus;
  pickupAddress: string;
  dropoffAddress: string;
  vehicleClass: string;
  paymentMethod: string;
  estimatedFare: number;
  finalFare: number | null;
  actualDistanceM: number | null;
  requestedAt: string;
  completedAt: string | null;
  cancelledBy: string | null;
  passenger: User | null;
  driver: { id: string; user: User } | null;
  vehicle: Vehicle | null;
}

export interface Stats {
  users: number;
  drivers: number;
  pendingDrivers: number;
  onlineDrivers: number;
  activeTrips: number;
  todayTrips: number;
  todayRevenue: number;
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
  isActive: boolean;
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
