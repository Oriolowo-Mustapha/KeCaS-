import assert from "node:assert/strict";
import test from "node:test";
import {
  buildExplorerGraph,
  filterExplorerRoutes,
  layoutSchematicNodes,
} from "../src/lib/route-explorer.ts";

const sampleRoutes = [
  {
    code: "KK-GATE-SUB",
    name: "Main Gate to SUB",
    category: "KEKE",
    description: null,
    stops: [
      { stopCode: "GATE", stopName: "Main Gate", seq: 1, minsFromStart: 0 },
      { stopCode: "SUB", stopName: "Student Union Building", seq: 2, minsFromStart: 6 },
    ],
  },
  {
    code: "SH-GATE-COL",
    name: "Gate to COLPHYS",
    category: "SHUTTLE",
    description: null,
    stops: [
      { stopCode: "GATE", stopName: "Main Gate", seq: 1, minsFromStart: 0 },
      { stopCode: "COL", stopName: "COLPHYS", seq: 2, minsFromStart: 10 },
    ],
  },
];

const sampleFares = [
  {
    scope: "ROUTE",
    routeCode: "KK-GATE-SUB",
    category: "KEKE",
    fromZoneCode: null,
    toZoneCode: null,
    amountKobo: 15000,
    effectiveFrom: "2026-01-01",
    effectiveTo: null,
    updatedAtUtc: null,
  },
];

test("buildExplorerGraph deduplicates stops and attaches route fares", () => {
  const graph = buildExplorerGraph(sampleRoutes, sampleFares);
  assert.equal(graph.routes.length, 2);
  assert.equal(graph.routes[0].fareKobo, 15000);
  assert.equal(graph.routes[1].fareKobo, null);
  assert.equal(graph.stops.length, 3);
  const gate = graph.stops.find((s) => s.stopCode === "GATE");
  assert.deepEqual(gate?.routeCodes, ["KK-GATE-SUB", "SH-GATE-COL"]);
});

test("filterExplorerRoutes matches stop name and vehicle category", () => {
  const graph = buildExplorerGraph(sampleRoutes, sampleFares);
  assert.equal(filterExplorerRoutes(graph.routes, "colphys", "ALL").length, 1);
  assert.equal(filterExplorerRoutes(graph.routes, "", "KEKE").length, 1);
  assert.equal(filterExplorerRoutes(graph.routes, "main gate", "SHUTTLE").length, 1);
});

test("layoutSchematicNodes places all stops within viewBox bounds", () => {
  const graph = buildExplorerGraph(sampleRoutes, sampleFares);
  const nodes = layoutSchematicNodes(graph.stops, 720, 260);
  assert.equal(nodes.length, 3);
  for (const n of nodes) {
    assert.ok(n.x >= 40 && n.x <= 680);
    assert.ok(n.y >= 40 && n.y <= 220);
  }
});
