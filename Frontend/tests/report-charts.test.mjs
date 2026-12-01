import assert from "node:assert/strict";
import test from "node:test";
import { extractBarSeries, extractFleetDistribution } from "../src/lib/report-charts.ts";

test("extractBarSeries extracts label and numeric value pairs", () => {
  const report = {
    report: "trips",
    generatedAtUtc: "2026-12-01T12:00:00Z",
    columns: ["day", "trips_count"],
    rows: [
      ["2026-11-29", 12],
      ["2026-11-30", 18],
    ],
  };

  assert.deepEqual(extractBarSeries(report), [
    { label: "2026-11-29", value: 12 },
    { label: "2026-11-30", value: 18 },
  ]);
  assert.deepEqual(extractBarSeries(null), []);
});

test("extractFleetDistribution computes percentages from fleet report", () => {
  const report = {
    report: "fleet",
    generatedAtUtc: "2026-12-01T12:00:00Z",
    columns: ["status", "count"],
    rows: [
      ["ACTIVE", 15],
      ["IN_MAINTENANCE", 5],
    ],
  };

  assert.deepEqual(extractFleetDistribution(report), [
    { label: "ACTIVE", count: 15, pct: 75 },
    { label: "IN MAINTENANCE", count: 5, pct: 25 },
  ]);
});
