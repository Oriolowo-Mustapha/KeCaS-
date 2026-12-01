import type { FareItem, Route, RouteStop } from "./schemas";

export interface ExplorerStopNode {
  stopCode: string;
  stopName: string;
  routeCodes: string[];
}

export interface ExplorerRouteSummary {
  code: string;
  name: string;
  category: Route["category"];
  description: string | null;
  fareKobo: number | null;
  totalMinutes: number;
  stops: RouteStop[];
}

export interface ExplorerGraph {
  routes: ExplorerRouteSummary[];
  stops: ExplorerStopNode[];
}

export interface SchematicNodePosition {
  stopCode: string;
  stopName: string;
  x: number;
  y: number;
  routeCodes: string[];
}

export function buildExplorerGraph(
  routes: readonly Route[],
  fares: readonly FareItem[],
): ExplorerGraph {
  const fareByRoute = new Map<string, number>();
  for (const f of fares) {
    if (f.routeCode && !fareByRoute.has(f.routeCode)) {
      fareByRoute.set(f.routeCode, f.amountKobo);
    }
  }

  const stopMap = new Map<string, ExplorerStopNode>();
  const summaries: ExplorerRouteSummary[] = routes.map((route) => {
    const sortedStops = [...route.stops].sort((a, b) => a.seq - b.seq);
    for (const s of sortedStops) {
      const existing = stopMap.get(s.stopCode);
      if (existing) {
        if (!existing.routeCodes.includes(route.code)) {
          existing.routeCodes.push(route.code);
        }
      } else {
        stopMap.set(s.stopCode, {
          stopCode: s.stopCode,
          stopName: s.stopName,
          routeCodes: [route.code],
        });
      }
    }

    const totalMinutes =
      sortedStops.length > 0
        ? Math.max(...sortedStops.map((s) => s.minsFromStart))
        : 0;

    return {
      code: route.code,
      name: route.name,
      category: route.category,
      description: route.description,
      fareKobo: fareByRoute.get(route.code) ?? null,
      totalMinutes,
      stops: sortedStops,
    };
  });

  return {
    routes: summaries,
    stops: [...stopMap.values()],
  };
}

export function filterExplorerRoutes(
  routes: readonly ExplorerRouteSummary[],
  query: string,
  category: "ALL" | Route["category"],
): ExplorerRouteSummary[] {
  const q = query.trim().toLowerCase();
  return routes.filter((r) => {
    if (category !== "ALL" && r.category !== category) {
      return false;
    }
    if (!q) return true;
    return (
      r.code.toLowerCase().includes(q) ||
      r.name.toLowerCase().includes(q) ||
      r.stops.some(
        (s) =>
          s.stopName.toLowerCase().includes(q) ||
          s.stopCode.toLowerCase().includes(q),
      )
    );
  });
}

export function layoutSchematicNodes(
  stops: readonly ExplorerStopNode[],
  width = 720,
  height = 260,
): SchematicNodePosition[] {
  if (stops.length === 0) return [];

  const padX = 56;
  const usableW = Math.max(120, width - padX * 2);
  const twoRows = stops.length > 6;
  const topCount = twoRows ? Math.ceil(stops.length / 2) : stops.length;

  return stops.map((stop, idx) => {
    const row = twoRows && idx >= topCount ? 1 : 0;
    const rowLen = row === 0 ? topCount : stops.length - topCount;
    const col = row === 0 ? idx : idx - topCount;
    const x =
      rowLen <= 1
        ? width / 2
        : Math.round(padX + (col / (rowLen - 1)) * usableW);
    const y = twoRows ? (row === 0 ? 78 : height - 74) : Math.round(height / 2);
    return {
      stopCode: stop.stopCode,
      stopName: stop.stopName,
      x,
      y,
      routeCodes: stop.routeCodes,
    };
  });
}
