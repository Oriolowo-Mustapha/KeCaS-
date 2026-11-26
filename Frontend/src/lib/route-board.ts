import type { BoardRow, Route } from "./schemas.ts";

export type RouteBoardFilter = "ALL" | Route["category"];

export function filterBoardRows(
  rows: readonly BoardRow[],
  filter: RouteBoardFilter,
): BoardRow[] {
  if (filter === "ALL") return [...rows];
  return rows.filter((row) => row.route.category === filter);
}
