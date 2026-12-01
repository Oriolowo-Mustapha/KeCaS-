"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Footer } from "@/components/Footer";
import { RouteSequence } from "@/components/RouteSequence";
import { SplitFlapText } from "@/components/SplitFlapText";
import { useAuthSession } from "@/components/useAuthSession";
import {
  autoAssignBooking,
  formatNaira,
  getRouteQueueStatus,
  type AutoAssignBookingResponse,
  type RouteQueueItem,
} from "@/lib/app-api";
import { isStaffRole } from "@/lib/auth-validation";
import { searchBoardRows, type RouteBoardFilter } from "@/lib/route-board";
import { naira, type BoardRow } from "@/lib/schemas";
import styles from "./routes.module.css";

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

interface Props {
  rows: BoardRow[] | null;
  initialFilter?: RouteBoardFilter;
  initialQuery?: string;
}

export function RouteBoardClient({
  rows,
  initialFilter = "ALL",
  initialQuery = "",
}: Props) {
  const { user, dashboardHref } = useAuthSession();
  const [filter, setFilter] = useState<RouteBoardFilter>(initialFilter);
  const [query, setQuery] = useState(initialQuery);
  const [queueItems, setQueueItems] = useState<RouteQueueItem[]>([]);
  const [seatsByRoute, setSeatsByRoute] = useState<Record<string, number>>({});
  const [busyRoute, setBusyRoute] = useState<string | null>(null);
  const [assignError, setAssignError] = useState<string | null>(null);
  const [assignedRide, setAssignedRide] = useState<AutoAssignBookingResponse | null>(null);

  useEffect(() => {
    let active = true;
    getRouteQueueStatus().then((res) => {
      if (active && res.ok) setQueueItems(res.data);
    });
    return () => {
      active = false;
    };
  }, []);

  const isPassenger = Boolean(user && !isStaffRole(user.roles));
  const queueByRoute = new Map(queueItems.map((q) => [q.routeCode, q]));

  async function onBoardRoute(routeCode: string) {
    setAssignError(null);
    setAssignedRide(null);
    setBusyRoute(routeCode);
    const partySize = seatsByRoute[routeCode] ?? 1;
    const res = await autoAssignBooking({ routeCode, partySize });
    setBusyRoute(null);

    if (!res.ok) {
      setAssignError(res.message);
      return;
    }

    setAssignedRide(res.data);
    getRouteQueueStatus().then((q) => {
      if (q.ok) setQueueItems(q.data);
    });
  }

  const visibleRows = rows === null ? null : searchBoardRows(rows, filter, query);
  const activeFlap = FILTERS.find((item) => item.id === filter)?.flap ?? "ALL ROUTES";

  return (
    <>
      <div className={styles.page}>
        <nav className={styles.topBar} aria-label="Primary navigation">
          <Link className={styles.brand} href="/" aria-label="KeCaS home">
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
            <Link href="/">Home</Link>
            <Link href="/routes" className={styles.activeLink} aria-current="page">
              Route board
            </Link>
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

        <main className={styles.container}>
          <section className={styles.board} aria-labelledby="full-route-board-title">
            <div className={styles.boardHead}>
              <div>
                <h1 id="full-route-board-title">All campus routes</h1>
                <p>Live keke, cab, and shuttle routes and fares posted by the union office</p>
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
              <div className={styles.controls}>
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
                <input
                  type="search"
                  className={styles.search}
                  placeholder="Search by route code, name, or stop (e.g. Camp, Senate, Hostels)…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  aria-label="Search posted campus routes"
                />
              </div>
            ) : null}

            {assignError ? (
              <div className={styles.emptyState} role="alert" style={{ marginBottom: "1rem" }}>
                <h2>Could not assign ride</h2>
                <p>{assignError}</p>
              </div>
            ) : null}

            {assignedRide ? (
              <div className={styles.routeRow} role="status" style={{ marginBottom: "1rem" }}>
                <div className={styles.routeRowHead}>
                  <div>
                    <span className={styles.routeCode}>{assignedRide.rideCode}</span>{" "}
                    <strong>
                      {assignedRide.vehicleCode} ({assignedRide.vehiclePlate})
                    </strong>
                    <p className={styles.vehicleClass} style={{ display: "block" }}>
                      {assignedRide.assignmentMode === "FILLING_LOADING_VEHICLE"
                        ? "Joined loading vehicle on this route"
                        : "Assigned next free driver in FIFO queue"}{" "}
                      · {assignedRide.routeCode} · {assignedRide.seatsRemaining} seat(s) left
                      {assignedRide.totalFareKobo !== null
                        ? ` · Total: ${formatNaira(assignedRide.totalFareKobo)}`
                        : ""}
                    </p>
                  </div>
                  <Link href="/book" className={styles.rowBook}>
                    <span>Open Pass &amp; Pay</span>
                  </Link>
                </div>
              </div>
            ) : null}

            {visibleRows === null ? (
              <div className={styles.emptyState} role="status">
                <h2>Route information is being updated</h2>
                <p>Check with the rank for today&rsquo;s posted routes and fares.</p>
              </div>
            ) : visibleRows.length === 0 ? (
              <div className={styles.emptyState} role="status">
                <h2>No matching routes found</h2>
                <p>Try clearing your search or choosing another vehicle class.</p>
              </div>
            ) : (
              <div className={styles.grid}>
                {visibleRows.map((row) => {
                  const queue = queueByRoute.get(row.route.code);
                  const queueText = queue
                    ? queue.loadingVehicles > 0
                      ? `${queue.loadingVehicles} loading (${queue.openLoadingSeats} seat${queue.openLoadingSeats === 1 ? "" : "s"} left)`
                      : queue.freeVehiclesInQueue > 0
                        ? `${queue.freeVehiclesInQueue} ready in queue`
                        : "No vehicles free"
                    : null;
                  const seats = seatsByRoute[row.route.code] ?? 1;

                  return (
                    <article className={styles.routeRow} key={row.route.code}>
                      <div className={styles.routeRowHead}>
                        <div className={styles.routeIdentity}>
                          <span className={styles.routeCode}>{row.route.code}</span>
                          <div>
                            <h2 className={styles.routeName}>{row.route.name}</h2>
                            <span className={styles.vehicleClass}>
                              {row.route.category}
                              {queueText ? ` · ${queueText}` : ""}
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
                        {isPassenger ? (
                          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                            <select
                              aria-label={`Seats for ${row.route.code}`}
                              value={seats}
                              onChange={(e) =>
                                setSeatsByRoute((prev) => ({
                                  ...prev,
                                  [row.route.code]: Number(e.target.value),
                                }))
                              }
                              style={{
                                minBlockSize: "2.5rem",
                                paddingInline: "0.5rem",
                                borderRadius: "var(--radius-control)",
                                border: "1px solid var(--border)",
                                background: "#fff",
                                color: "var(--color-forest)",
                              }}
                            >
                              {[1, 2, 3, 4].map((n) => (
                                <option key={n} value={n}>
                                  {n} {n === 1 ? "seat" : "seats"}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              className={styles.rowBook}
                              disabled={busyRoute === row.route.code}
                              onClick={() => onBoardRoute(row.route.code)}
                            >
                              <span>
                                {busyRoute === row.route.code ? "Assigning…" : "Board ride"}
                              </span>
                            </button>
                          </div>
                        ) : (
                          <Link
                            href={`/signin?route=${encodeURIComponent(row.route.code)}`}
                            className={styles.rowBook}
                          >
                            <span>Board ride</span>
                            <svg className={styles.arrowIcon} viewBox="0 0 16 16" aria-hidden="true">
                              <path d="M3 8h10M9 4l4 4-4 4" />
                            </svg>
                          </Link>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            <div className={styles.boardFoot}>
              <span>
                {visibleRows === null || rows === null
                  ? "FUNAAB rank dispatch · awaiting live feed"
                  : `Showing ${visibleRows.length} of ${rows.length} posted route${rows.length === 1 ? "" : "s"}`}
              </span>
              <Link href="/book">Open passenger booking desk →</Link>
            </div>
          </section>
        </main>
      </div>
      <Footer />
    </>
  );
}
