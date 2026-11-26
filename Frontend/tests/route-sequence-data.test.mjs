import assert from "node:assert/strict";
import test from "node:test";
import { orderedRouteStops } from "../src/lib/route-sequence-data.ts";

const stop = (stopCode, seq, minsFromStart) => ({
  stopCode,
  stopName: `Stop ${stopCode}`,
  seq,
  minsFromStart,
});

test("orderedRouteStops sorts by sequence without mutating API data", () => {
  const stops = [stop("C", 3, 12), stop("A", 1, 0), stop("B", 2, 6)];

  assert.deepEqual(
    orderedRouteStops(stops).map(({ stopCode }) => stopCode),
    ["A", "B", "C"],
  );
  assert.deepEqual(
    stops.map(({ stopCode }) => stopCode),
    ["C", "A", "B"],
  );
});

test("orderedRouteStops handles an empty route", () => {
  assert.deepEqual(orderedRouteStops([]), []);
});
