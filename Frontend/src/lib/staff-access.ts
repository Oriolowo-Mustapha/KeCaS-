export interface StaffCapabilities {
  canViewVehicles: boolean;
  canManageVehicles: boolean;
  canViewDrivers: boolean;
  canManageDrivers: boolean;
  canCheckInOthers: boolean;
  canManageNetwork: boolean;
  canProposeFares: boolean;
  canApproveFares: boolean;
  canManageTrips: boolean;
  canManageBookings: boolean;
  canRecordPayments: boolean;
  canManageNotices: boolean;
  canViewReports: boolean;
  canManageUsers: boolean;
}

export function staffCapabilities(
  permissions: readonly string[],
): StaffCapabilities {
  const has = (permission: string) => permissions.includes(permission);

  return {
    canViewVehicles: has("vehicles:view"),
    canManageVehicles: has("vehicles:manage"),
    canViewDrivers: has("vehicles:view"),
    canManageDrivers: has("vehicles:manage"),
    canCheckInOthers: has("drivers:checkin"),
    canManageNetwork: has("network:manage"),
    canProposeFares: has("fares:propose"),
    canApproveFares: has("fares:approve"),
    canManageTrips: has("trips:manage"),
    canManageBookings: has("bookings:manage"),
    canRecordPayments: has("payments:record"),
    canManageNotices: has("trips:manage"),
    canViewReports: has("reports:view"),
    canManageUsers: has("users:manage"),
  };
}
