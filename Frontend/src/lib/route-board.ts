import type { BoardRow, Route } from "./schemas.ts";

export type RouteBoardFilter = "ALL" | Route["category"];

export const HERO_ROUTE_BOARD_LIMIT = 3;

export function filterBoardRows(
  rows: readonly BoardRow[],
  filter: RouteBoardFilter,
): BoardRow[] {
  if (filter === "ALL") return [...rows];
  return rows.filter((row) => row.route.category === filter);
}

export function searchBoardRows(
  rows: readonly BoardRow[],
  filter: RouteBoardFilter,
  query: string,
): BoardRow[] {
  const byClass = filterBoardRows(rows, filter);
  const needle = query.trim().toLowerCase();
  if (!needle) return byClass;

  return byClass.filter(({ route }) => {
    if (
      route.code.toLowerCase().includes(needle) ||
      route.name.toLowerCase().includes(needle) ||
      route.category.toLowerCase().includes(needle)
    ) {
      return true;
    }

    return route.stops.some(
      (stop) =>
        stop.stopCode.toLowerCase().includes(needle) ||
        stop.stopName.toLowerCase().includes(needle),
    );
  });
}

export function previewBoardRows(
  rows: readonly BoardRow[],
  limit: number = HERO_ROUTE_BOARD_LIMIT,
): BoardRow[] {
  return rows.slice(0, Math.max(0, limit));
}
