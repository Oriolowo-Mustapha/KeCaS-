import assert from "node:assert/strict";
import test from "node:test";
import { availabilityMessage, canCancelBooking } from "../src/lib/booking-state.ts";

test("only an undecided seat request can be cancelled by its passenger", () => {
  assert.equal(canCancelBooking("REQUESTED"), true);
  assert.equal(canCancelBooking("CONFIRMED"), false);
  assert.equal(canCancelBooking("COMPLETED"), false);
  assert.equal(canCancelBooking("NO_SHOW"), false);
});

test("availabilityMessage distinguishes loading, empty, and unavailable states", () => {
  assert.equal(availabilityMessage(false, null), "Loading availability…");
  assert.equal(availabilityMessage(true, null), "Live availability is unavailable right now.");
  assert.equal(availabilityMessage(true, { items: [] }), "No vehicles checked in right now.");
  assert.equal(availabilityMessage(true, { items: [{ count: 1 }] }), null);
});
