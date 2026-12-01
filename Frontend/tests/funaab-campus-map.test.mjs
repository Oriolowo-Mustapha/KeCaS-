import assert from "node:assert/strict";
import { test } from "node:test";
import { CAMPUS_IMAGE, CAMPUS_LANDMARKS, campusLandmark, traceCampusLeg, traceCampusStops } from "../src/lib/funaab-campus-map.ts";

test("campus routing follows the pictured gate entrance and central road", () => {
  const path = traceCampusLeg("GATE", "SEN");
  assert.deepEqual(path[0], [836, 765]);
  assert.ok(path.some(([x, y]) => x === 826 && y === 509));
  assert.deepEqual(path.at(-1), [924, 506]);
  assert.deepEqual(traceCampusLeg("SEN", "GATE"), [...path].reverse());
});

test("posted routes map known aliases without joining across unpictured stops", () => {
  assert.equal(campusLandmark("S01")?.code, "GATE");
  assert.equal(campusLandmark("S02")?.code, "LIB");
  assert.deepEqual(traceCampusStops(["S01", "S07", "S02"]), []);
  assert.deepEqual(traceCampusStops(["S01", "S02", "S07"]), [traceCampusLeg("GATE", "LIB")]);
});

test("each selectable landmark has an in-image road connection", () => {
  for (const { code, pin: [x, y] } of CAMPUS_LANDMARKS) {
    assert.ok(x >= 0 && x <= CAMPUS_IMAGE.width && y >= 0 && y <= CAMPUS_IMAGE.height, code);
    assert.ok(traceCampusLeg("GATE", code).length > 0, code);
  }
});
