import assert from "node:assert/strict";
import test from "node:test";
import { parsePublicRoutes } from "../src/lib/public-routes.ts";

const validRoute = {
  code: "CAMPUS-1",
  name: "North gate to Hostel",
  category: "KEKE",
  description: null,
  stops: [
    { stopCode: "NG", stopName: "North gate", seq: 1, minsFromStart: 0 },
    { stopCode: "LIB", stopName: "Library", seq: 2, minsFromStart: 6 },
  ],
};

test("parsePublicRoutes returns validated public route items", () => {
  assert.deepEqual(parsePublicRoutes({ items: [validRoute] }), [validRoute]);
});

test("parsePublicRoutes rejects malformed stops instead of drawing invented routes", () => {
  assert.equal(
    parsePublicRoutes({
      items: [{ ...validRoute, stops: [{ stopName: "Unknown stop", seq: 1 }] }],
    }),
    null,
  );
});
