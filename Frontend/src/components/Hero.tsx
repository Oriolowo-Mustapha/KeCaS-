"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { RouteSequence } from "@/components/RouteSequence";
import { SplitFlapText } from "@/components/SplitFlapText";
import { useAuthSession } from "@/components/useAuthSession";
import { getRouteQueueStatus, type RouteQueueItem } from "@/lib/app-api";
import { naira, type BoardRow } from "@/lib/schemas";
import {
  HERO_ROUTE_BOARD_LIMIT,
  filterBoardRows,
  previewBoardRows,
  type RouteBoardFilter,
} from "@/lib/route-board";
import styles from "./hero.module.css";

const FILTERS: ReadonlyArray<{
  id: RouteBoardFilter;
  label: string;
  flap: string;
}> = [
  { id: "ALL", label: "All routes", flap: "ALL ROUTES" },
  { id: "KEKE", label: "Keke", flap: "KEKE RANK" },
  { id: "CAB", label: "Cab", flap: "CAB STAND" },
  { id: "SHUTTLE", label: "Shuttle", flap: "SHUTTLE" },
];

const WAYFINDING_BEACONS = [
  { filter: "KEKE" as const, label: "Keke", detail: "4 seats" },
  { filter: "CAB" as const, label: "Cab", detail: "4 seats" },
  { filter: "SHUTTLE" as const, label: "Shuttle", detail: "8 seats (2+3+3)" },
];

export function Hero({ rows }: { rows: BoardRow[] | null }) {
  const { user, dashboardHref } = useAuthSession();
  const [filter, setFilter] = useState<RouteBoardFilter>("ALL");
  const [queueItems, setQueueItems] = useState<RouteQueueItem[]>([]);

  useEffect(() => {
    let active = true;
    getRouteQueueStatus().then((res) => {
      if (active && res.ok) setQueueItems(res.data);
    });
    return () => {
      active = false;
    };
  }, []);

  const queueByRoute = new Map(queueItems.map((q) => [q.routeCode, q]));
  const filteredRows = rows === null ? null : filterBoardRows(rows, filter);
  const visibleRows =
    filteredRows === null ? null : previewBoardRows(filteredRows, HERO_ROUTE_BOARD_LIMIT);
  const activeFlap = FILTERS.find((item) => item.id === filter)?.flap ?? "ALL ROUTES";
  const routesHref = filter === "ALL" ? "/routes" : `/routes?class=${filter}`;

  function selectRouteForBooking(code: string) {
    window.dispatchEvent(new CustomEvent("kecas:select-route", { detail: code }));
    document.getElementById("book")?.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <header className={styles.header} id="top">
      <nav className={styles.topBar} aria-label="Primary navigation">
        <Link className={styles.brand} href="/" aria-label="KeCaS route board">
          <svg viewBox="0 0 28 28" aria-hidden="true">
            <path d="M5 22V6h18" />
            <path d="M5 14h13v8" />
            <circle cx="5" cy="22" r="2.5" />
            <circle cx="23" cy="6" r="2.5" />
            <circle cx="18" cy="14" r="2.5" />
          </svg>
          <span>KeCaS</span>
        </Link>
        <div className={styles.topLinks}>
          <Link href="/routes">Route board</Link>
          <a href="#explore">Campus map</a>
          <a href="#verify">Vehicle check</a>
          {user && dashboardHref ? (
            <Link href={dashboardHref} className={styles.signInLink}>
              Dashboard
            </Link>
          ) : (
            <>
              <Link href="/book">Passenger desk</Link>
              <Link href="/signup">Sign up</Link>
              <Link href="/signin" className={styles.signInLink}>
                Sign in
              </Link>
            </>
          )}
        </div>
      </nav>

      <div className={styles.heroGrid}>
        <section className={styles.heroCopy} aria-labelledby="public-route-title">
          <h1 id="public-route-title">
            Find the campus route before you reach the rank
          </h1>
          <p>
            KeCaS brings posted keke, cab, and shuttle routes together with the
            fare and stop information riders need across FUNAAB.
          </p>
          <div className={styles.heroActions}>
            <a id="public-route-action" className="button" href="#routes">
              Find a route
            </a>
            <a className={styles.secondaryAction} href="#verify">
              Check a vehicle
            </a>
          </div>

          <div className={styles.beaconStrip} role="group" aria-label="Campus vehicle classes">
            {WAYFINDING_BEACONS.map((beacon) => {
              const active = filter === beacon.filter;
              return (
                <button
                  key={beacon.filter}
                  type="button"
                  className={`${styles.beacon} ${active ? styles.beaconActive : ""}`}
                  aria-pressed={active}
                  onClick={() =>
                    setFilter((prev) => (prev === beacon.filter ? "ALL" : beacon.filter))
                  }
                >
                  <span className={styles.beaconDot} aria-hidden="true" />
                  <span className={styles.beaconLabel}>{beacon.label}</span>
                  <span className={styles.beaconDetail}>{beacon.detail}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className={styles.board} id="routes" aria-labelledby="route-board-title">
          <div className={styles.boardHead}>
            <div>
              <h2 id="route-board-title">Route board</h2>
              <p>Routes and fares posted by the union office</p>
            </div>
            <SplitFlapText
              text={activeFlap}
              columns={10}
              size="sm"
              tone="forest"
              ariaLabel={`Active board filter: ${activeFlap}`}
            />
          </div>

          {rows !== null ? (
            <div className={styles.filters} role="group" aria-label="Filter routes by vehicle class">
              {FILTERS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`${styles.filter} ${filter === item.id ? styles.filterActive : ""}`}
                  aria-pressed={filter === item.id}
                  onClick={() => setFilter(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          ) : null}

          {visibleRows === null || filteredRows === null ? (
            <div className={styles.emptyState} role="status">
              <div className={styles.emptyHead}>
                <h3>Route information is being updated</h3>
                <p>Check with the rank for today&rsquo;s posted routes and fares.</p>
              </div>
              <div className={styles.rankDirectory}>
                {WAYFINDING_BEACONS.map((item) => (
                  <div className={styles.rankClassRow} key={item.filter}>
                    <span className={styles.rankClassCode}>{item.filter}</span>
                    <span className={styles.rankClassLabel}>{item.label}</span>
                    <span className={styles.rankClassCap}>{item.detail}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : visibleRows.length === 0 ? (
            <div className={styles.emptyState} role="status">
              <h3>No routes are posted in this class</h3>
              <p>Choose another vehicle class or check with the rank.</p>
            </div>
          ) : (
            <div className={styles.rows}>
              {visibleRows.map((row) => (
                <RouteBoardRow
                  key={row.route.code}
                  row={row}
                  queue={queueByRoute.get(row.route.code)}
                  onBook={() => selectRouteForBooking(row.route.code)}
                />
              ))}
            </div>
          )}

          <div className={styles.boardFoot}>
            <span>
              {filteredRows === null || visibleRows === null
                ? "FUNAAB rank dispatch · awaiting live feed"
                : filteredRows.length > visibleRows.length
                  ? `Showing ${visibleRows.length} of ${filteredRows.length} live routes`
                  : `${filteredRows.length} live route${filteredRows.length === 1 ? "" : "s"} in this view`}
            </span>
            <Link href={routesHref} className={styles.viewAllLink}>
              View all routes →
            </Link>
          </div>
        </section>
      </div>
    </header>
  );
}

function RouteBoardRow({
  row,
  queue,
  onBook,
}: {
  row: BoardRow;
  queue?: RouteQueueItem;
  onBook: () => void;
}) {
  const queueLabel = queue
    ? queue.loadingVehicles > 0
      ? `${queue.loadingVehicles} loading (${queue.openLoadingSeats} seat${queue.openLoadingSeats === 1 ? "" : "s"} left)`
      : queue.freeVehiclesInQueue > 0
        ? `${queue.freeVehiclesInQueue} ready in queue`
        : "No vehicles free"
    : null;

  return (
    <article className={styles.routeRow}>
      <div className={styles.routeRowHead}>
        <div className={styles.routeIdentity}>
          <span className={styles.routeCode}>{row.route.code}</span>
          <div>
            <h3 className={styles.routeName}>{row.route.name}</h3>
            <span className={styles.vehicleClass}>
              {row.route.category}
              {queueLabel ? ` · ${queueLabel}` : ""}
            </span>
          </div>
        </div>
        <div className={styles.fareBlock}>
          {row.fareKobo !== null ? (
            <>
              <span className={styles.fare}>{naira(row.fareKobo)}</span>
              <span className={styles.fareScope}>{row.fareLabel}</span>
            </>
          ) : (
            <span className={styles.fareMissing}>Ask at the rank</span>
          )}
        </div>
      </div>
      <RouteSequence route={row.route} compact />
      <div className={styles.routeRowFoot}>
        <span className={styles.stopCount}>
          {row.route.stops.length} listed stop{row.route.stops.length === 1 ? "" : "s"}
        </span>
        <button type="button" className={styles.rowBook} onClick={onBook}>
          <span>Board ride</span>
          <svg className={styles.arrowIcon} viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3 8h10M9 4l4 4-4 4" />
          </svg>
        </button>
      </div>
    </article>
  );
}
