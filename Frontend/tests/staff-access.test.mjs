import assert from "node:assert/strict";
import test from "node:test";
import { staffCapabilities } from "../src/lib/staff-access.ts";

test("manager permissions map to the backend's operational capabilities", () => {
  const access = staffCapabilities([
    "vehicles:view",
    "vehicles:manage",
    "drivers:checkin",
    "network:manage",
    "fares:propose",
    "fares:approve",
    "trips:manage",
    "bookings:manage",
    "payments:record",
    "reports:view",
  ]);

  assert.deepEqual(access, {
    canViewVehicles: true,
    canManageVehicles: true,
    canViewDrivers: true,
    canManageDrivers: true,
    canCheckInOthers: true,
    canManageNetwork: true,
    canProposeFares: true,
    canApproveFares: true,
    canManageTrips: true,
    canManageBookings: true,
    canRecordPayments: true,
    canManageNotices: true,
    canViewReports: true,
    canManageUsers: false,
  });
});

test("operator does not receive route, fare, notice, or booking management", () => {
  const access = staffCapabilities([
    "vehicles:view",
    "vehicles:manage",
    "drivers:checkin",
    "payments:record",
    "reports:view",
  ]);

  assert.equal(access.canViewVehicles, true);
  assert.equal(access.canViewDrivers, true);
  assert.equal(access.canManageVehicles, true);
  assert.equal(access.canManageDrivers, true);
  assert.equal(access.canCheckInOthers, true);
  assert.equal(access.canRecordPayments, true);
  assert.equal(access.canViewReports, true);
  assert.equal(access.canManageNetwork, false);
  assert.equal(access.canProposeFares, false);
  assert.equal(access.canApproveFares, false);
  assert.equal(access.canManageTrips, false);
  assert.equal(access.canManageBookings, false);
  assert.equal(access.canManageNotices, false);
  assert.equal(access.canManageUsers, false);
});

test("driver self-service does not imply staff management permissions", () => {
  const access = staffCapabilities([]);

  assert.equal(access.canManageTrips, false);
  assert.equal(access.canCheckInOthers, false);
  assert.equal(access.canViewVehicles, false);
  assert.equal(access.canManageBookings, false);
});
