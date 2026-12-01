import assert from "node:assert/strict";
import test from "node:test";
import { staffNavigationFor } from "../src/lib/staff-navigation.ts";

const labels = (permissions) =>
  staffNavigationFor(permissions).map((item) => item.label);

test("manager sees operations pages but not user administration", () => {
  assert.deepEqual(
    labels([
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
    ]),
    [
      "Overview",
      "Trips & shifts",
      "Bookings & payments",
      "Fleet & fares",
      "Notices & feedback",
      "Reports & audit",
      "Passenger desk",
    ],
  );
});

test("operator sees fleet, check-in, payments, and reports without privileged pages", () => {
  assert.deepEqual(
    labels([
      "vehicles:view",
      "vehicles:manage",
      "drivers:checkin",
      "payments:record",
      "reports:view",
    ]),
    [
      "Overview",
      "Trips & shifts",
      "Bookings & payments",
      "Fleet & fares",
      "Reports & audit",
      "Passenger desk",
    ],
  );
});

test("driver without management permissions gets self-service navigation only", () => {
  assert.deepEqual(labels([]), ["Overview", "Trips & shifts", "Passenger desk"]);
});

test("driver role includes dedicated Driver console link", () => {
  assert.deepEqual(
    staffNavigationFor([], ["DRIVER"]).map((item) => item.label),
    ["Overview", "Driver console", "Trips & shifts", "Passenger desk"],
  );
});
