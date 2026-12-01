import assert from "node:assert/strict";
import test from "node:test";
import {
  FUNAAB_CORE_BOUNDS,
  FUNAAB_FULL_BOUNDS,
  buildGoogleMapsDirectionsUrl,
  estimateMultiStopRoute,
  findShortestCampusRoute,
  projectGeoToSvg,
} from "../src/lib/funaab-router.ts";

test("findShortestCampusRoute computes real FUNAAB Alabata + Ceremonial path", () => {
  const plan = findShortestCampusRoute("CAMP", "CENG", "KEKE");
  assert.ok(plan);
  assert.equal(plan.fromCode, "CAMP");
  assert.equal(plan.toCode, "CENG");
  assert.ok(plan.totalDistanceMeters > 4500);
  assert.ok(plan.totalMinutes > 0);
  assert.ok(plan.roadNames.includes("Alabata Road"));
  assert.ok(plan.roadNames.includes("Ceremonial Road"));
  assert.equal(plan.stops[0].minsFromStart, 0);
});

test("estimateMultiStopRoute computes monotonic stop minutes", () => {
  const plan = estimateMultiStopRoute(["GATE", "PARK", "SEN"], "SHUTTLE");
  assert.ok(plan);
  assert.equal(plan.stops.length, 3);
  assert.equal(plan.stops[0].minsFromStart, 0);
  assert.ok(plan.stops[1].minsFromStart > 0);
  assert.ok(plan.stops[2].minsFromStart > plan.stops[1].minsFromStart);
});

test("projectGeoToSvg places Main Gate inside SVG bounds", () => {
  const full = projectGeoToSvg(7.2215, 3.4335, FUNAAB_FULL_BOUNDS, 760, 420, 36);
  const core = projectGeoToSvg(7.2215, 3.4335, FUNAAB_CORE_BOUNDS, 760, 420, 36);
  assert.ok(full.x >= 36 && full.x <= 724);
  assert.ok(full.y >= 36 && full.y <= 384);
  assert.ok(core.x >= 36 && core.x <= 724);
});

test("buildGoogleMapsDirectionsUrl produces valid Google Maps directions link", () => {
  const url = buildGoogleMapsDirectionsUrl("CAMP", "SEN");
  assert.ok(url);
  assert.match(url, /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&origin=7\.1985,3\.4075&destination=7\.231,3\.4378/);
});
