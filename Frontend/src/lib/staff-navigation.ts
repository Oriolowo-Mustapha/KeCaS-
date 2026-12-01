export interface StaffNavigationItem {
  href: string;
  label: string;
}

import { staffCapabilities } from "./staff-access.ts";

export function staffNavigationFor(
  permissions: readonly string[],
  roles: readonly string[] = [],
): StaffNavigationItem[] {
  const access = staffCapabilities(permissions);
  const isDriver = roles.some((r) => r.toUpperCase() === "DRIVER");

  return [
    { href: "/app", label: "Overview" },
    ...(isDriver ? [{ href: "/app/driver", label: "Driver console" }] : []),
    { href: "/app/dispatch", label: "Trips & shifts" },
    ...(access.canManageBookings || access.canRecordPayments
      ? [{ href: "/app/bookings", label: "Bookings & payments" }]
      : []),
    ...(access.canViewVehicles ||
    access.canManageVehicles ||
    access.canProposeFares ||
    access.canApproveFares ||
    access.canManageNetwork
      ? [{ href: "/app/fleet", label: "Fleet & fares" }]
      : []),
    ...(access.canManageNotices || access.canManageBookings
      ? [{ href: "/app/notices", label: "Notices & feedback" }]
      : []),
    ...(access.canViewReports || access.canManageUsers
      ? [{ href: "/app/reports", label: "Reports & audit" }]
      : []),
    { href: "/book", label: "Passenger desk" },
  ];
}
