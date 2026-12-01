"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app/AppShell";
import { RouteSequence } from "@/components/RouteSequence";
import { useStaffSession } from "@/components/app/useStaffSession";
import styles from "@/components/app/framed-sheet.module.css";
import {
  formatDateTime,
  getAvailability,
  getPublicRoutes,
  hasPermission,
  listBookings,
  listMyTrips,
  listShifts,
  listTrips,
  type AvailabilityResponse,
  type BookingItem,
  type ShiftItem,
  type TripItem,
} from "@/lib/app-api";
import type { Route } from "@/lib/schemas";

export default function AppOverviewPage() {
  const { user, loading, nav } = useStaffSession({
    requiredRoles: ["ADMIN", "MANAGER", "OPERATOR"],
  });
  const [availability, setAvailability] = useState<AvailabilityResponse | null>(null);
  const [publishedRoutes, setPublishedRoutes] = useState<Route[] | null>(null);
  const [trips, setTrips] = useState<TripItem[]>([]);
  const [shifts, setShifts] = useState<ShiftItem[]>([]);
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [tripTotal, setTripTotal] = useState<number>(0);
  const [bookingTotal, setBookingTotal] = useState<number>(0);

  useEffect(() => {
    if (!user) return;
    let active = true;

    getAvailability().then((result) => {
      if (active && result.ok) setAvailability(result.data);
    });
    getPublicRoutes().then((result) => {
      if (active) setPublishedRoutes(result.ok ? result.data : []);
    });

    if (hasPermission(user, "trips:manage")) {
      listTrips(1, 6).then((result) => {
        if (active && result.ok) {
          setTrips(result.data.items);
          setTripTotal(result.data.total);
        }
      });
    } else {
      listMyTrips(1, 6).then((result) => {
        if (active && result.ok) {
          setTrips(result.data.items);
          setTripTotal(result.data.total);
        }
      });
    }

    if (hasPermission(user, "drivers:checkin")) {
      listShifts(1, 6, true).then((result) => {
        if (active && result.ok) setShifts(result.data.items);
      });
    }

    if (hasPermission(user, "bookings:manage")) {
      listBookings(1, 6, "REQUESTED").then((result) => {
        if (active && result.ok) {
          setBookings(result.data.items);
          setBookingTotal(result.data.total);
        }
      });
    }

    return () => {
      active = false;
    };
  }, [user]);

  const activeRoute =
    publishedRoutes?.find((route) => route.code === trips[0]?.routeCode) ??
    publishedRoutes?.[0] ??
    null;

  return (
    <AppShell scopeLabel="Operations" nav={nav} user={user}>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.pageTitle}>Dispatch overview</h1>
          <p className={styles.pageSub}>Trips and booking requests that need attention</p>
        </div>
        {hasPermission(user, "trips:manage") ? (
          <Link href="/app/dispatch" className={styles.btnPrimary}>
            Schedule a trip
          </Link>
        ) : null}
      </div>

      {loading ? (
        <div className={styles.empty} role="status">Loading session…</div>
      ) : (
        <>
          <div className={styles.splitGrid}>
            <section className={styles.card} aria-labelledby="route-activity-title">
              <div className={styles.cardTitle}>
                <h2 id="route-activity-title">Route activity</h2>
                <Link href="/app/dispatch" className={styles.btnSecondary}>
                  View trips
                </Link>
              </div>
              {activeRoute ? (
                <>
                  <div className={styles.routeSummary}>
                    <span className={styles.mono}>{activeRoute.code}</span>
                    <span className={styles.routeName}>{activeRoute.name}</span>
                    <span className={styles.routeStopCount}>
                      {activeRoute.stops.length} stops
                    </span>
                  </div>
                  <RouteSequence route={activeRoute} orientation="horizontal" />
                </>
              ) : (
                <div className={styles.empty} role="status">
                  {publishedRoutes === null
                    ? "Loading published routes…"
                    : "Published route details are unavailable."}
                </div>
              )}
            </section>

            <aside className={styles.overviewAside}>
              <section className={styles.card} aria-labelledby="pending-bookings-title">
                <div className={styles.cardTitle}>
                  <h2 id="pending-bookings-title">Pending seat requests</h2>
                  {hasPermission(user, "bookings:manage") ? (
                    <span className={styles.mono}>{bookingTotal}</span>
                  ) : null}
                  {hasPermission(user, "bookings:manage") ? (
                    <Link href="/app/bookings" className={styles.btnSecondary}>
                      Review
                    </Link>
                  ) : null}
                </div>
                {!hasPermission(user, "bookings:manage") ? (
                  <div className={styles.empty}>Booking review is limited to authorized staff.</div>
                ) : bookings.length === 0 ? (
                  <div className={styles.empty}>No pending seat requests.</div>
                ) : (
                  <div className={styles.tableWrap} role="region" aria-label="Pending booking requests" tabIndex={0}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th>Booking</th>
                          <th className={styles.num}>Seats</th>
                          <th>Requested</th>
                        </tr>
                      </thead>
                      <tbody>
                        {bookings.map((booking) => (
                          <tr key={booking.id}>
                            <td className={styles.mono}>{booking.bookingCode}</td>
                            <td className={styles.num}>{booking.partySize}</td>
                            <td>{formatDateTime(booking.createdAtUtc)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className={styles.card} aria-labelledby="availability-title">
                <div className={styles.cardTitle}>
                  <h2 id="availability-title">Availability by category</h2>
                </div>
                {availability && availability.items.length > 0 ? (
                  <div className={styles.tableWrap} role="region" aria-label="Availability by category" tabIndex={0}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th>Category</th>
                          <th className={styles.num}>On shift</th>
                        </tr>
                      </thead>
                      <tbody>
                        {availability.items.map((item) => (
                          <tr key={item.value}>
                            <td>{item.value}</td>
                            <td className={styles.num}>{item.count}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className={styles.empty}>No vehicles are currently checked in.</div>
                )}
              </section>
            </aside>
          </div>

          <section className={styles.kpiStrip} aria-label="Current fleet and trip totals">
            <div className={styles.kpiCell}>
              <div className={styles.kpiLabel}>Trips in view</div>
              <div className={styles.kpiValue}>{tripTotal}</div>
              <div className={styles.kpiCaption}>Scheduled or assigned</div>
            </div>
            <div className={styles.kpiCell}>
              <div className={styles.kpiLabel}>Vehicles on shift</div>
              <div className={styles.kpiValue}>{availability?.total ?? "—"}</div>
              <div className={styles.kpiCaption}>Checked in right now</div>
            </div>
            <div className={styles.kpiCell}>
              <div className={styles.kpiLabel}>Open shifts</div>
              <div className={styles.kpiValue}>
                {hasPermission(user, "drivers:checkin") ? shifts.length : "—"}
              </div>
              <div className={styles.kpiCaption}>Active driver-vehicle pairs</div>
            </div>
          </section>

          <section className={styles.card} aria-labelledby="recent-trips-title">
            <div className={styles.cardTitle}>
              <h2 id="recent-trips-title">Recent trips</h2>
              <Link href="/app/dispatch" className={styles.btnSecondary}>
                View all trips
              </Link>
            </div>
            {trips.length === 0 ? (
              <div className={styles.empty}>No trips recorded yet.</div>
            ) : (
              <div className={styles.tableWrap} role="region" aria-label="Recent trips" tabIndex={0}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Trip</th>
                      <th>Route</th>
                      <th>Vehicle</th>
                      <th>Status</th>
                      <th>Starts</th>
                    </tr>
                  </thead>
                  <tbody>
                    {trips.map((trip) => (
                      <tr key={trip.id}>
                        <td className={styles.mono}>{trip.tripCode}</td>
                        <td>{trip.routeCode}</td>
                        <td className={styles.mono}>{trip.vehicleCode ?? "—"}</td>
                        <td>
                          <span className={styles.badge}>{trip.status}</span>
                        </td>
                        <td>{formatDateTime(trip.startsAtUtc)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </AppShell>
  );
}
