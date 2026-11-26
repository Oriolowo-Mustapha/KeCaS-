import assert from "node:assert/strict";
import test from "node:test";
import { filterBoardRows } from "../src/lib/route-board.ts";

const row = (code, category) => ({
  route: { code, category },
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
