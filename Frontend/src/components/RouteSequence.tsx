import type { Route } from "@/lib/schemas";
import { orderedRouteStops } from "@/lib/route-sequence-data";
import styles from "./route-sequence.module.css";

export interface RouteSequenceProps {
  route: Pick<Route, "code" | "name" | "stops">;
  orientation?: "horizontal" | "vertical";
  selectedStopCode?: string;
  compact?: boolean;
}

export function RouteSequence({
  route,
  orientation = "horizontal",
  selectedStopCode,
  compact = false,
}: RouteSequenceProps) {
  const stops = orderedRouteStops(route.stops);

  if (stops.length === 0) {
    return (
      <p className={styles.empty} role="status">
        Stops will be posted by the rank.
      </p>
    );
  }

  return (
    <ol
      className={`${styles.sequence} ${compact ? styles.compact : ""}`}
      data-orientation={orientation}
      aria-label={`Stops on ${route.name}, route ${route.code}`}
    >
      {stops.map((stop, index) => {
        const selected = stop.stopCode === selectedStopCode;
        return (
          <li
            key={`${stop.stopCode}-${stop.seq}`}
            className={styles.stop}
            data-selected={selected || undefined}
            data-first={index === 0 || undefined}
            data-last={index === stops.length - 1 || undefined}
          >
            <span className={styles.marker} aria-hidden="true" />
            <span className={styles.details}>
              <span className={styles.name}>{stop.stopName}</span>
              <span className={styles.meta}>
                <span className={styles.code}>{stop.stopCode}</span>
                <span>{stop.minsFromStart === 0 ? "Start" : `${stop.minsFromStart} min`}</span>
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
