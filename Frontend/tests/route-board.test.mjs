import assert from "node:assert/strict";
import test from "node:test";
import {
  HERO_ROUTE_BOARD_LIMIT,
  filterBoardRows,
  previewBoardRows,
  searchBoardRows,
} from "../src/lib/route-board.ts";

const row = (code, category, name = `${code} Route`, stops = []) => ({
  route: { code, category, name, stops },
  fareKobo: null,
  fareLabel: null,
});

test("filterBoardRows keeps all routes and their source order for ALL", () => {
  const rows = [row("A", "KEKE"), row("B", "CAB"), row("C", "SHUTTLE")];
  assert.deepEqual(filterBoardRows(rows, "ALL"), rows);
});

test("filterBoardRows selects one vehicle class without mutating the board", () => {
  const rows = [row("A", "KEKE"), row("B", "CAB"), row("C", "KEKE")];
  assert.deepEqual(
    filterBoardRows(rows, "KEKE").map(({ route }) => route.code),
    ["A", "C"],
  );
  assert.deepEqual(rows.map(({ route }) => route.code), ["A", "B", "C"]);
});

test("previewBoardRows caps rows at HERO_ROUTE_BOARD_LIMIT without mutating input", () => {
  const rows = [
    row("R1", "KEKE"),
    row("R2", "CAB"),
    row("R3", "SHUTTLE"),
    row("R4", "KEKE"),
    row("R5", "CAB"),
  ];
  const preview = previewBoardRows(rows);
  assert.equal(preview.length, HERO_ROUTE_BOARD_LIMIT);
  assert.deepEqual(
    preview.map(({ route }) => route.code),
    ["R1", "R2", "R3"],
  );
  assert.equal(rows.length, 5);
  assert.equal(previewBoardRows(rows.slice(0, 2)).length, 2);
});

test("searchBoardRows filters by vehicle class and route or stop text", () => {
  const rows = [
    row("KK-GATE-SEN", "KEKE", "Main Gate to Senate", [
      { stopCode: "GATE", stopName: "FUNAAB Main Gate" },
      { stopCode: "SEN", stopName: "Senate Building" },
    ]),
    row("CB-CAMP-GATE", "CAB", "Camp to Main Gate", [
      { stopCode: "CAMP", stopName: "Camp Junction (Osiele)" },
      { stopCode: "GATE", stopName: "FUNAAB Main Gate" },
    ]),
    row("KK-GATE-HSTL", "KEKE", "Main Gate to Hostels", [
      { stopCode: "GATE", stopName: "FUNAAB Main Gate" },
      { stopCode: "HSTL", stopName: "Tinubu Hostels" },
    ]),
  ];

  assert.deepEqual(
    searchBoardRows(rows, "ALL", "osiele").map(({ route }) => route.code),
    ["CB-CAMP-GATE"],
  );
  assert.deepEqual(
    searchBoardRows(rows, "KEKE", "senate").map(({ route }) => route.code),
    ["KK-GATE-SEN"],
  );
  assert.deepEqual(
    searchBoardRows(rows, "KEKE", "osiele").map(({ route }) => route.code),
    [],
  );
});
