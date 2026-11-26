export interface RouteSequenceStop {
  stopCode: string;
  stopName: string;
  seq: number;
  minsFromStart: number;
}

export function orderedRouteStops(
  stops: readonly RouteSequenceStop[],
): RouteSequenceStop[] {
  return [...stops].sort((a, b) => a.seq - b.seq);
}
