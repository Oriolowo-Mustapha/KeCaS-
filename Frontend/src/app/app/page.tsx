"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app/AppShell";
import { FadeIn } from "@/components/ui/MotionPrimitives";
import { CardListSkeleton, TableSkeleton } from "@/components/ui/Skeleton";
import { useStaffSession } from "@/components/app/useStaffSession";
import styles from "@/components/app/framed-sheet.module.css";
import {
  formatDateTime,
  formatNaira,
  getAvailability,
  getVehicleBoard,
  hasPermission,
  listBookings,
  listMyTrips,
  listShifts,
  listTrips,
  type AvailabilityResponse,
  type BookingItem,
  type ShiftItem,
  type TripItem,
  type VehicleBoardClassItem,
} from "@/lib/app-api";

export default function AppOverviewPage() {
  const { user, loading, nav } = useStaffSession({
    requiredRoles: ["ADMIN", "MANAGER", "OPERATOR"],
  });
  const [availability, setAvailability] = useState<AvailabilityResponse | null>(null);
  const [vehicleBoard, setVehicleBoard] = useState<VehicleBoardClassItem[] | null>(null);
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
    getVehicleBoard().then((result) => {
      if (active) setVehicleBoard(result.ok ? result.data : []);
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

  return (
    <AppShell scopeLabel="Operations" nav={nav} user={user}>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.pageTitle}>Dispatch overview</h1>
          <p className={styles.pageSub}>Live vehicle bay, fares, and passenger rides</p>
        </div>
        <Link href="/app/fleet" className={styles.btnSecondary}>
          Manage fleet &amp; fares
        </Link>
      </div>

      {loading ? (
        <CardListSkeleton count={3} />
      ) : (
        <>
          <div className={styles.splitGrid}>
            <section className={styles.card} aria-labelledby="vehicle-bay-title">
              <div className={styles.cardTitle}>
                <h2 id="vehicle-bay-title">Vehicle bay &amp; fares</h2>
                <Link href="/app/dispatch" className={styles.btnSecondary}>
                  View trips
                </Link>
              </div>
              {vehicleBoard && vehicleBoard.length > 0 ? (
                <div className={styles.tableWrap} role="region" aria-label="Vehicle bay and fares" tabIndex={0}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Vehicle</th>
                        <th className={styles.num}>Price</th>
                        <th scope="col" className={styles.num}>Open seats</th>
                        <th scope="col" className={styles.num}>Full</th>
                        <th scope="col" className={styles.num}>En route</th>
                        <th scope="col" className={styles.num}>Ready</th>
                      </tr>
                    </thead>
                    <tbody>
                      {vehicleBoard.map((item) => (
                        <tr key={item.category}>
                          <td className={styles.mono}>{item.label} ({item.capacity}s)</td>
                          <td className={styles.num}>
                            {item.fareKobo ? formatNaira(item.fareKobo) : "Not set"}
                          </td>
                          <td className={styles.num}>
                            {item.loadingVehicles.reduce((total, vehicle) => total + vehicle.seatsRemaining, 0)}
                          </td>
                          <td className={styles.num}>{item.fullVehicles ?? "—"}</td>
                          <td className={styles.num}>{item.enRouteVehicles ?? "—"}</td>
                          <td className={styles.num}>{item.freeVehiclesInQueue}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : vehicleBoard === null ? (
                <TableSkeleton rows={3} cols={6} />
              ) : (
                <div className={styles.empty} role="status">
                  No vehicles or prices configured yet.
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

          <FadeIn>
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
          </FadeIn>

          <FadeIn delay={0.05}>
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
          </FadeIn>
        </>
      )}
    </AppShell>
  );
}
