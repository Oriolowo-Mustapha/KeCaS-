import { apiFetch, type ApiResult } from "./client-api";
import { parsePublicRoutes } from "./public-routes";
import { reportTableSchema, type ReportTable, type Route } from "./schemas";
import { clearCachedSession, writeCachedSession } from "./session-cache";

export interface UserSession {
  id: string;
  fullName: string;
  email: string;
  roles: string[];
  permissions: string[];
  expiresAtUtc?: string;
}

export interface Paged<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface BookingItem {
  id: string;
  bookingCode: string;
  passengerId: string;
  tripId: string;
  tripCode: string | null;
  routeCode: string | null;
  vehicleCode: string | null;
  vehiclePlate: string | null;
  vehicleCategory?: string | null;
  farePerSeatKobo: number | null;
  pickupStopId: string | null;
  dropoffStopId: string | null;
  partySize: number;
  status: string;
  rideCode: string | null;
  decisionReason: string | null;
  createdAtUtc: string;
  tripStartsAtUtc?: string | null;
  boardingDeadlineUtc?: string | null;
  driverName?: string | null;
  paymentHoldExpiresAtUtc?: string | null;
  tripIsLive?: boolean | null;
}

export interface BookableTrip {
  id: string;
  tripCode: string;
  startsAt: string;
  endsAt: string;
  vehicleCode: string | null;
  vehiclePlate: string | null;
  vehicleCategory: string | null;
  capacity: number;
  confirmedSeats: number;
  availableSeats: number;
  fareKobo: number | null;
}

export interface AutoAssignBookingResponse {
  bookingId: string;
  bookingCode: string;
  rideCode: string;
  status: string;
  tripId: string;
  tripCode: string;
  routeCode: string;
  routeName: string;
  vehicleCode: string;
  vehiclePlate: string;
  vehicleCategory: string;
  vehicleCapacity: number;
  seatsRemaining: number;
  startsAtUtc: string;
  endsAtUtc: string;
  farePerSeatKobo: number | null;
  totalFareKobo: number | null;
  assignmentMode: "SELECTED_LOADING_VEHICLE" | "FILLING_LOADING_VEHICLE" | "FIFO_NEXT_DRIVER";
  boardingDeadlineUtc?: string | null;
  driverFirstName?: string | null;
  driverName?: string | null;
}

export interface LoadingVehicleItem {
  tripId: string;
  tripCode: string;
  vehicleCode: string;
  vehiclePlate: string;
  seatsTaken: number;
  capacity: number;
  seatsRemaining: number;
  startsAtUtc: string;
  endsAtUtc: string;
  fareKobo: number | null;
}

export interface LocationFareItem {
  location: string;
  fareKobo: number;
}

export interface VehicleBoardClassItem {
  category: "KEKE" | "CAB" | "SHUTTLE";
  label: string;
  capacity: number;
  fareKobo: number | null;
  freeVehiclesInQueue: number;
  loadingVehicles: LoadingVehicleItem[];
  fullVehicles?: number;
  enRouteVehicles?: number;
  locationFares?: LocationFareItem[];
}

export interface RouteQueueItem {
  routeCode: string;
  loadingVehicles: number;
  openLoadingSeats: number;
  freeVehiclesInQueue: number;
}

export interface TripItem {
  id: string;
  tripCode: string;
  routeId: string;
  routeCode: string;
  vehicleId: string | null;
  vehicleCode: string | null;
  vehiclePlate: string | null;
  vehicleCapacity: number | null;
  confirmedSeats: number;
  driverId: string | null;
  source: string;
  status: string;
  startsAtUtc: string;
  endsAtUtc: string;
  cancelReason: string | null;
  fareKobo: number | null;
}

export interface OperatorItem {
  id: string;
  name: string;
  kind: string;
  isActive: boolean;
}

export interface ShiftItem {
  id: string;
  driverId: string;
  vehicleId: string;
  rankStopId: string | null;
  rankStopCode: string | null;
  startedAtUtc: string;
  endedAtUtc: string | null;
  closedBy: string | null;
}

export interface CheckInVehicleOption {
  id: string;
  code: string;
  plateNumber: string;
  category: string;
  capacity: number;
}

export interface CheckInStopOption {
  id: string;
  code: string;
  name: string;
}

export interface CheckInOptionsResponse {
  driverLinked: boolean;
  vehicles: CheckInVehicleOption[];
  rankStops: CheckInStopOption[];
}

export interface VehicleItem {
  id: string;
  code: string;
  plateNumber: string;
  category: string;
  capacity: number;
  status: string;
  statusChangedAt: string;
  operatorId: string;
}

export interface DriverItem {
  id: string;
  userId: string | null;
  operatorId: string;
  licenceMasked: string;
  licenceExpiry: string;
  status: string;
  name?: string | null;
  email?: string | null;
}

export interface ZoneItem {
  id: string;
  code: string;
  name: string;
}

export interface StopItem {
  id: string;
  code: string;
  name: string;
  zoneId: string;
  zoneCode: string;
  isRank: boolean;
}

export interface RouteAdminItem {
  id: string;
  code: string;
  name: string;
  category: string;
  description: string | null;
  isActive: boolean;
  stops: { stopCode: string; stopName: string; seq: number; minsFromStart: number }[];
}

export interface FareAdminItem {
  id: string;
  scope: string;
  routeId: string | null;
  routeCode: string | null;
  category: string | null;
  fromZoneId: string | null;
  fromZoneCode: string | null;
  toZoneId: string | null;
  toZoneCode: string | null;
  amountKobo: number;
  effectiveFrom: string;
  effectiveTo: string | null;
  status: string;
  proposedBy: string;
  approvedBy: string | null;
  approvedAtUtc: string | null;
  locationLabel?: string | null;
}

export interface NoticeAdminItem {
  id: string;
  title: string;
  body: string;
  audience: string;
  category: string;
  publishAtUtc: string;
  expiresAtUtc: string | null;
  status: string;
  createdAtUtc: string;
}

export interface FeedbackItem {
  id: string;
  tripId: string | null;
  kind: string;
  message: string;
  rating: number | null;
  contact: string | null;
  status: string;
  createdAtUtc: string;
}

export interface PaymentItem {
  id: string;
  bookingId: string | null;
  tripId: string | null;
  amountKobo: number;
  method: string;
  status: string;
  reference: string | null;
  recordedAtUtc: string;
  requiresReconciliation?: boolean;
}

export interface AuditEventItem {
  id: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  before: string | null;
  after: string | null;
  occurredAtUtc: string;
}

export interface UserItem {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  status: string;
  roles: string[];
  lastLoginAt: string | null;
}

export interface AvailabilityResponse {
  asOfUtc: string;
  items: { value: string; count: number }[];
  total: number;
}

export interface ForgotPasswordResponse {
  message: string;
}

export interface TripManifestItem {
  bookingId: string;
  bookingCode: string;
  rideCode: string | null;
  passengerName: string;
  partySize: number;
  status: string;
  createdAtUtc: string;
  pickupStopName?: string | null;
  dropoffStopName?: string | null;
}

export interface PublicStopItem {
  id: string;
  code: string;
  name: string;
  isRank: boolean;
}

export interface TripManifestResponse {
  tripId: string;
  tripCode: string;
  routeCode: string;
  status: string;
  startsAtUtc: string;
  endsAtUtc: string;
  confirmedSeats: number;
  items: TripManifestItem[];
}

export interface VerifyRideCodeResponse {
  valid: boolean;
  bookingId: string;
  bookingCode: string;
  rideCode: string | null;
  passengerName: string;
  partySize: number;
  status: string;
  tripId: string;
  tripCode: string;
  routeCode: string;
  startsAtUtc: string;
  boardedNow: boolean;
  tripIsLive?: boolean;
}

export interface MyPaymentItem {
  id: string;
  bookingId: string;
  bookingCode: string;
  amountKobo: number;
  method: string;
  status: string;
  reference: string | null;
  recordedAtUtc: string;
  requiresReconciliation?: boolean;
}

export interface BachsCheckoutResponse {
  paymentId: string;
  reference: string;
  amountKobo: number;
  checkoutUrl: string;
  isSimulated: boolean;
}

// ── Auth ──
export async function register(body: {
  fullName: string;
  email: string;
  password: string;
  phone?: string | null;
}): Promise<ApiResult<UserSession>> {
  const res = await apiFetch<UserSession>("/api/v1/auth/register", {
    method: "POST",
    body,
    skipCsrf: true,
  });
  if (res.ok) writeCachedSession(res.data);
  return res;
}

export async function login(
  email: string,
  password: string,
): Promise<ApiResult<UserSession>> {
  const res = await apiFetch<UserSession>("/api/v1/auth/login", {
    method: "POST",
    body: { email, password },
    skipCsrf: true,
  });
  if (res.ok) writeCachedSession(res.data);
  return res;
}

export async function logout(): Promise<ApiResult<void>> {
  const res = await apiFetch<void>("/api/v1/auth/logout", { method: "POST" });
  clearCachedSession();
  return res;
}

export async function getMe(): Promise<ApiResult<UserSession>> {
  const res = await apiFetch<UserSession>("/api/v1/auth/me");
  if (res.ok) {
    writeCachedSession(res.data);
  } else if (res.status === 401) {
    clearCachedSession();
  }
  return res;
}

export const changePassword = (currentPassword: string, newPassword: string) =>
  apiFetch<void>("/api/v1/auth/change-password", {
    method: "POST",
    body: { currentPassword, newPassword },
  });

export const forgotPassword = (email: string) =>
  apiFetch<ForgotPasswordResponse>("/api/v1/auth/forgot-password", {
    method: "POST",
    body: { email },
    skipCsrf: true,
  });

export const checkResetLink = (token: string, signal: AbortSignal) =>
  apiFetch<{ status: "valid" | "used" | "invalid" }>("/api/v1/auth/reset-password/check", {
    method: "POST",
    body: { token },
    skipCsrf: true,
    signal,
  });

export const resetPassword = (token: string, newPassword: string) =>
  apiFetch<void>("/api/v1/auth/reset-password", {
    method: "POST",
    body: { token, newPassword },
    skipCsrf: true,
  });

// ── Public ──
export async function getPublicRoutes(): Promise<ApiResult<Route[]>> {
  const response = await apiFetch<unknown>("/api/v1/public/routes");
  if (!response.ok) return response;

  const routes = parsePublicRoutes(response.data);
  if (routes === null) {
    return {
      ok: false,
      status: 502,
      message: "Published routes could not be loaded.",
    };
  }

  return { ok: true, data: routes };
}

export const getAvailability = () =>
  apiFetch<AvailabilityResponse>("/api/v1/public/availability");

export const getRouteQueueStatus = () =>
  apiFetch<RouteQueueItem[]>("/api/v1/public/route-queue");

export const getVehicleBoard = () =>
  apiFetch<VehicleBoardClassItem[]>("/api/v1/public/vehicle-board");

export const getPublicStops = () =>
  apiFetch<{ items: PublicStopItem[] }>("/api/v1/public/stops");

// ── Bookings ──
export const listBookableTrips = (routeCode: string, signal?: AbortSignal) =>
  apiFetch<BookableTrip[]>(
    `/api/v1/bookings/trips?routeCode=${encodeURIComponent(routeCode)}`,
    { signal },
  );

export const createBooking = (body: {
  tripId: string;
  pickupStopId?: string | null;
  dropoffStopId?: string | null;
  partySize: number;
}) =>
  apiFetch<{ bookingId: string; bookingCode: string }>("/api/v1/bookings", {
    method: "POST",
    body,
  });

export const autoAssignBooking = (body: {
  routeCode?: string | null;
  partySize: number;
  vehicleCategory?: "KEKE" | "CAB" | "SHUTTLE" | null;
  pickupStopId?: string | null;
  dropoffStopId?: string | null;
  preferredTripId?: string | null;
  scheduledForUtc?: string | null;
  destinationLocation?: string | null;
}) =>
  apiFetch<AutoAssignBookingResponse | ScheduledRideItem>("/api/v1/bookings/assign", {
    method: "POST",
    body,
  });

export interface ScheduledRideItem {
  id: string;
  vehicleCategory: string;
  partySize: number;
  destinationLocation: string | null;
  pickupUtc: string;
  expiresAtUtc: string;
  status: "PENDING" | "EXPIRED" | "ASSIGNED";
}

export const listScheduledRides = () => apiFetch<ScheduledRideItem[]>("/api/v1/bookings/scheduled/mine");

export const listMyBookings = (page = 1, pageSize = 20, status?: string) =>
  apiFetch<Paged<BookingItem>>(
    `/api/v1/bookings/mine?page=${page}&pageSize=${pageSize}${status ? `&status=${encodeURIComponent(status)}` : ""}`,
  );

export const listBookings = (page = 1, pageSize = 20, status?: string) =>
  apiFetch<Paged<BookingItem>>(
    `/api/v1/bookings?page=${page}&pageSize=${pageSize}${status ? `&status=${encodeURIComponent(status)}` : ""}`,
  );

export const confirmBooking = (id: string) =>
  apiFetch<{ rideCode: string }>(`/api/v1/bookings/${id}/confirm`, { method: "POST" });

export const rejectBooking = (id: string, reason?: string) =>
  apiFetch<void>(`/api/v1/bookings/${id}/reject`, {
    method: "POST",
    body: { reason: reason || null },
  });

export const cancelBooking = (id: string) =>
  apiFetch<void>(`/api/v1/bookings/${id}/cancel`, { method: "POST" });

export const completeBooking = (id: string) =>
  apiFetch<void>(`/api/v1/bookings/${id}/complete`, { method: "POST" });

export const noShowBooking = (id: string, reason?: string) =>
  apiFetch<void>(`/api/v1/bookings/${id}/no-show`, {
    method: "POST",
    body: { reason: reason || null },
  });

export const verifyRideCode = (body: {
  code: string;
  tripId?: string | null;
  markBoarded?: boolean;
}) =>
  apiFetch<VerifyRideCodeResponse>("/api/v1/bookings/verify-ride-code", {
    method: "POST",
    body,
  });

// ── Feedback ──
export const submitFeedback = (body: {
  tripId?: string | null;
  kind: string;
  message: string;
  rating?: number | null;
  contact?: string | null;
}) =>
  apiFetch<{ id: string }>("/api/v1/feedback", {
    method: "POST",
    body,
  });

export const listFeedback = (page = 1, pageSize = 20, status?: string) =>
  apiFetch<Paged<FeedbackItem>>(
    `/api/v1/feedback?page=${page}&pageSize=${pageSize}${status ? `&status=${encodeURIComponent(status)}` : ""}`,
  );

export const reviewFeedback = (id: string, target: "REVIEWED" | "RESOLVED") =>
  apiFetch<void>(`/api/v1/feedback/${id}/review`, {
    method: "POST",
    body: { target },
  });

// ── Trips & Shifts ──
export const listTrips = (page = 1, pageSize = 25, status?: string) =>
  apiFetch<Paged<TripItem>>(
    `/api/v1/trips?page=${page}&pageSize=${pageSize}${status ? `&status=${encodeURIComponent(status)}` : ""}`,
  );

export const listMyTrips = (page = 1, pageSize = 25, status?: string) =>
  apiFetch<Paged<TripItem>>(
    `/api/v1/trips/mine?page=${page}&pageSize=${pageSize}${status ? `&status=${encodeURIComponent(status)}` : ""}`,
  );

export const getTripManifest = (tripId: string) =>
  apiFetch<TripManifestResponse>(`/api/v1/trips/${tripId}/manifest`);

export const createTrip = (body: {
  routeId?: string | null;
  vehicleId: string;
  driverId: string;
  startsAtUtc: string;
  endsAtUtc: string;
  source: "SCHEDULED" | "LOGGED";
  fareKobo?: number | null;
}) => apiFetch<{ id: string }>("/api/v1/trips", { method: "POST", body });

export const updateTrip = (
  id: string,
  body: {
    startsAtUtc?: string | null;
    endsAtUtc?: string | null;
    routeId?: string | null;
    vehicleId?: string | null;
    driverId?: string | null;
    rowVersion?: number | null;
    fareKobo?: number | null;
  },
) => apiFetch<void>(`/api/v1/trips/${id}`, { method: "PATCH", body });

export const startTrip = (id: string) =>
  apiFetch<void>(`/api/v1/trips/${id}/start`, { method: "POST" });

export const completeTrip = (id: string) =>
  apiFetch<void>(`/api/v1/trips/${id}/complete`, {
    method: "POST",
    body: { actualEndUtc: new Date().toISOString() },
  });

export const cancelTrip = (id: string, reason: string) =>
  apiFetch<void>(`/api/v1/trips/${id}/cancel`, {
    method: "POST",
    body: { reason },
  });

export const listShifts = (page = 1, pageSize = 25, openOnly?: boolean) =>
  apiFetch<Paged<ShiftItem>>(
    `/api/v1/shifts?page=${page}&pageSize=${pageSize}${openOnly !== undefined ? `&openOnly=${openOnly}` : ""}`,
  );

export const listMyShifts = (page = 1, pageSize = 25, openOnly?: boolean) =>
  apiFetch<Paged<ShiftItem>>(
    `/api/v1/shifts/mine?page=${page}&pageSize=${pageSize}${openOnly !== undefined ? `&openOnly=${openOnly}` : ""}`,
  );

export const getCheckInOptions = () =>
  apiFetch<CheckInOptionsResponse>("/api/v1/shifts/check-in-options");

export const checkInShift = (body: {
  driverId?: string | null;
  vehicleId: string;
  rankStopId?: string | null;
}) => apiFetch<{ id: string }>("/api/v1/shifts/check-in", { method: "POST", body });

export const checkOutShift = (id: string) =>
  apiFetch<void>(`/api/v1/shifts/${id}/check-out`, { method: "POST" });

// ── Fleet & Network & Fares ──
export const listOperators = () =>
  apiFetch<{ items: OperatorItem[] }>("/api/v1/operators");

export const listVehicles = (page = 1, pageSize = 50) =>
  apiFetch<Paged<VehicleItem>>(`/api/v1/vehicles?page=${page}&pageSize=${pageSize}`);

export const createVehicle = (body: {
  code?: string | null;
  plateNumber: string;
  category: "KEKE" | "CAB" | "SHUTTLE";
  capacity: number;
  operatorId?: string | null;
}) => apiFetch<{ id: string; code?: string }>("/api/v1/vehicles", { method: "POST", body });

export const changeVehicleStatus = (id: string, status: string, reason: string) =>
  apiFetch<void>(`/api/v1/vehicles/${id}/status`, {
    method: "POST",
    body: { status, reason },
  });

export const listDrivers = (page = 1, pageSize = 50) =>
  apiFetch<Paged<DriverItem>>(`/api/v1/drivers?page=${page}&pageSize=${pageSize}`);

export const createDriver = (body: {
  name?: string;
  email?: string;
  phone?: string | null;
  userId?: string | null;
  operatorId?: string | null;
  licenceNumber?: string | null;
  licenceExpiry: string;
}) => apiFetch<{ id: string; licenceNumber?: string; welcomeEmailSent?: boolean | null }>(
  "/api/v1/drivers", { method: "POST", body },
);

export const updateDriver = (
  id: string,
  body: {
    licenceNumber?: string | null;
    licenceExpiry?: string | null;
    status?: "ACTIVE" | "SUSPENDED" | "RETIRED" | null;
  },
) => apiFetch<void>(`/api/v1/drivers/${id}`, { method: "PATCH", body });

export const listZones = () =>
  apiFetch<{ items: ZoneItem[]; total: number }>("/api/v1/zones");

export const listStops = () =>
  apiFetch<{ items: StopItem[]; total: number }>("/api/v1/stops");

export const listRoutesAdmin = (page = 1, pageSize = 50) =>
  apiFetch<Paged<RouteAdminItem>>(`/api/v1/routes?page=${page}&pageSize=${pageSize}`);

export const createRoute = (body: {
  code: string;
  name: string;
  category: "KEKE" | "CAB" | "SHUTTLE";
  description?: string | null;
  stops: { stopId: string; seq: number; minsFromStart: number }[];
}) => apiFetch<{ id: string }>("/api/v1/routes", { method: "POST", body });

export const estimateRouteOnRoads = (
  stopCodes: string[],
  category: "KEKE" | "CAB" | "SHUTTLE",
) =>
  apiFetch<{
    totalDistanceMeters: number;
    totalMinutes: number;
    roadNames: string[];
    stops: { stopCode: string; stopName: string; seq: number; minsFromStart: number }[];
  }>("/api/v1/routes/estimate", { method: "POST", body: { stopCodes, category } });

export const listFaresAdmin = (page = 1, pageSize = 50) =>
  apiFetch<Paged<FareAdminItem>>(`/api/v1/fares?page=${page}&pageSize=${pageSize}`);

export const proposeFare = (body: {
  scope: string;
  routeId?: string | null;
  category?: string | null;
  fromZoneId?: string | null;
  toZoneId?: string | null;
  amountKobo: number;
  effectiveFrom: string;
  effectiveTo?: string | null;
  publishImmediately?: boolean;
  locationLabel?: string | null;
}) => apiFetch<{ id: string }>("/api/v1/fares", { method: "POST", body });

export const submitFare = (id: string) =>
  apiFetch<void>(`/api/v1/fares/${id}/submit`, { method: "POST" });

export const approveFare = (id: string) =>
  apiFetch<void>(`/api/v1/fares/${id}/approve`, { method: "POST" });

export const rejectFare = (id: string) =>
  apiFetch<void>(`/api/v1/fares/${id}/reject`, { method: "POST" });

// ── Notices & Payments ──
export const listNoticesAdmin = (page = 1, pageSize = 25) =>
  apiFetch<Paged<NoticeAdminItem>>(`/api/v1/notices?page=${page}&pageSize=${pageSize}`);

export const createNotice = (body: {
  title: string;
  body: string;
  audience: string;
  category: string;
  publishAtUtc: string;
  expiresAtUtc?: string | null;
}) => apiFetch<{ id: string }>("/api/v1/notices", { method: "POST", body });

export const publishNotice = (id: string) =>
  apiFetch<void>(`/api/v1/notices/${id}/publish`, { method: "POST" });

export const expireNotice = (id: string) =>
  apiFetch<void>(`/api/v1/notices/${id}/expire`, { method: "POST" });

export const listPayments = (page = 1, pageSize = 25) =>
  apiFetch<Paged<PaymentItem>>(`/api/v1/payments?page=${page}&pageSize=${pageSize}`);

export const recordPayment = (body: {
  bookingId?: string | null;
  tripId?: string | null;
  amountKobo: number;
  method: "CASH" | "TRANSFER" | "POS" | "OTHER";
  status: "PENDING" | "SUCCESSFUL" | "FAILED" | "REFUNDED";
  reference?: string | null;
}) => apiFetch<{ id: string }>("/api/v1/payments", { method: "POST", body });

export const listMyPayments = () =>
  apiFetch<MyPaymentItem[]>("/api/v1/payments/mine");

export const createBachsCheckout = (bookingId: string) =>
  apiFetch<BachsCheckoutResponse>("/api/v1/payments/bachs/checkout", {
    method: "POST",
    body: { bookingId },
  });

export const simulateBachsComplete = (reference: string) =>
  apiFetch<{ paymentId: string; status: string }>("/api/v1/payments/bachs/simulate-complete", {
    method: "POST",
    body: { reference },
  });

// ── Reports, Audit & Users ──
async function getReportTable(path: string): Promise<ApiResult<ReportTable>> {
  const response = await apiFetch<unknown>(path);
  if (!response.ok) return response;

  const parsed = reportTableSchema.safeParse(response.data);
  if (!parsed.success) {
    return {
      ok: false,
      status: 502,
      message: "The report data could not be read.",
    };
  }

  return { ok: true, data: parsed.data };
}

export const getTripsReport = () => getReportTable("/api/v1/reports/trips");
export const getFleetReport = () => getReportTable("/api/v1/reports/fleet");
export const getDriversReport = () => getReportTable("/api/v1/reports/drivers");
export const reportCsvUrl = (kind: "trips" | "fleet" | "drivers" | "availability-history" | "fare-history") =>
  `/api/v1/reports/${kind}?format=csv`;

export const listAuditEvents = (page = 1, pageSize = 25, entityType?: string) =>
  apiFetch<Paged<AuditEventItem>>(
    `/api/v1/audit-events?page=${page}&pageSize=${pageSize}${entityType ? `&entityType=${encodeURIComponent(entityType)}` : ""}`,
  );

export const listUsers = (page = 1, pageSize = 25) =>
  apiFetch<Paged<UserItem>>(`/api/v1/users?page=${page}&pageSize=${pageSize}`);

export const createUser = (body: {
  fullName: string;
  email: string;
  phone?: string | null;
  password: string;
  roles: string[];
}) => apiFetch<{ id: string }>("/api/v1/users", { method: "POST", body });

export const updateUser = (
  id: string,
  body: {
    fullName?: string | null;
    phone?: string | null;
    roles?: string[] | null;
  },
) => apiFetch<void>(`/api/v1/users/${id}`, { method: "PATCH", body });

export const deactivateUser = (id: string) =>
  apiFetch<void>(`/api/v1/users/${id}/deactivate`, { method: "POST" });

export const activateUser = (id: string) =>
  apiFetch<void>(`/api/v1/users/${id}/activate`, { method: "POST" });

export function hasPermission(user: UserSession | null, perm: string): boolean {
  if (!user) return false;
  return user.permissions.includes(perm);
}

export function formatNaira(kobo: number): string {
  const naira = Math.round(kobo / 100);
  return `₦${naira.toLocaleString("en-NG")}`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-NG", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export type { ApiResult };
