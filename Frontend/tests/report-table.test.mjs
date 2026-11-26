import assert from "node:assert/strict";
import test from "node:test";
import { reportTableSchema } from "../src/lib/schemas.ts";

const report = {
  report: "trips",
  generatedAtUtc: "2026-11-26T08:00:00Z",
  columns: ["date", "completed", "total"],
  rows: [["2026-11-25", 4, 7]],
};

test("reportTableSchema accepts the backend's shared table contract", () => {
  assert.equal(reportTableSchema.safeParse(report).success, true);
});

test("reportTableSchema rejects rows that do not match the declared columns", () => {
  assert.equal(
    reportTableSchema.safeParse({ ...report, rows: [["2026-11-25", 4]] }).success,
    false,
  );
});
