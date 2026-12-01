"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/app/AppShell";
import { LiveBadge } from "@/components/app/LiveBadge";
import { QrCodeSvg } from "@/components/QrCodeSvg";
import { RouteSequence } from "@/components/RouteSequence";
import { useTransitStream } from "@/components/app/useTransitStream";
import { dashboardPathFor, isStaffRole } from "@/lib/auth-validation";
import { availabilityMessage, canCancelBooking } from "@/lib/booking-state";
import { buildBoardingPassPayload } from "@/lib/qr-svg";
import styles from "@/components/app/framed-sheet.module.css";
import {
  autoAssignBooking,
  cancelBooking,
  createBachsCheckout,
  createBooking,
  formatDateTime,
  formatNaira,
  getAvailability,
  getMe,
  listBookableTrips,
  listMyBookings,
  listMyPayments,
  simulateBachsComplete,
  submitFeedback,
  type ApiResult,
  type AutoAssignBookingResponse,
  type AvailabilityResponse,
  type BachsCheckoutResponse,
  type BookableTrip,
  type BookingItem,
  type MyPaymentItem,
  type UserSession,
} from "@/lib/app-api";
import type { Route } from "@/lib/schemas";

interface Props {
  routes: Route[];
  initialRoute?: string;
  initialSeats?: string;
}

function statusBadgeClass(status: string): string {
  switch (status) {
    case "CONFIRMED":
    case "COMPLETED":
      return `${styles.badge} ${styles.badgeOk}`;
    case "REQUESTED":
      return `${styles.badge} ${styles.badgeWarn}`;
    case "REJECTED":
    case "CANCELLED":
    case "NO_SHOW":
      return `${styles.badge} ${styles.badgeBad}`;
    default:
      return styles.badge;
  }
}

export function BookingClient({ routes, initialRoute, initialSeats }: Props) {
  const router = useRouter();
  const [user, setUser] = useState<UserSession | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [tab, setTab] = useState<"book" | "mine" | "feedback">("book");

  const [availability, setAvailability] = useState<AvailabilityResponse | null>(null);
  const [availabilityLoaded, setAvailabilityLoaded] = useState(false);
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [payments, setPayments] = useState<MyPaymentItem[]>([]);
  const [loadingBookings, setLoadingBookings] = useState(false);
  const [passBooking, setPassBooking] = useState<BookingItem | null>(null);
  const [receiptPayment, setReceiptPayment] = useState<MyPaymentItem | null>(null);
  const [pendingCheckout, setPendingCheckout] = useState<BachsCheckoutResponse | null>(null);
  const [payBusyId, setPayBusyId] = useState<string | null>(null);
  const [payMsg, setPayMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Booking form state
  const [routeCode, setRouteCode] = useState(
    initialRoute && routes.some((r) => r.code === initialRoute)
      ? initialRoute
      : (routes[0]?.code ?? ""),
  );
  const [tripId, setTripId] = useState("");
  const [tripList, setTripList] = useState<{
    routeCode: string;
    result: ApiResult<BookableTrip[]>;
  } | null>(null);
  const [partySize, setPartySize] = useState(
    initialSeats && ["1", "2", "3"].includes(initialSeats) ? Number(initialSeats) : 1,
  );
  const [bookingMsg, setBookingMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [assignedRide, setAssignedRide] = useState<AutoAssignBookingResponse | null>(null);
  const [manualMode, setManualMode] = useState(false);

  // Feedback form state
  const [fbKind, setFbKind] = useState<"COMPLAINT" | "SUGGESTION" | "PRAISE">("SUGGESTION");
  const [fbRating, setFbRating] = useState<string>("5");
  const [fbMessage, setFbMessage] = useState("");
  const [fbContact, setFbContact] = useState("");
  const [fbMsg, setFbMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [fbBusy, setFbBusy] = useState(false);

  const loadBookings = useCallback(async () => {
    setLoadingBookings(true);
    const [res, payRes] = await Promise.all([listMyBookings(1, 30), listMyPayments()]);
    setLoadingBookings(false);
    if (res.ok) setBookings(res.data.items);
    if (payRes.ok) setPayments(payRes.data);
  }, []);

  const { connected } = useTransitStream(["bookings", "payments"], loadBookings, Boolean(user));

  useEffect(() => {
    getMe().then((res) => {
      if (res.ok) {
        const hasPassengerRole = res.data.roles.some(
          (r) => r.toUpperCase() === "PASSENGER",
        );
        if (isStaffRole(res.data.roles) && !hasPassengerRole) {
          router.replace(dashboardPathFor(res.data.roles));
          return;
        }
        setUser(res.data);
        loadBookings();
      }
      setAuthLoaded(true);
    });
    getAvailability().then((res) => {
      if (res.ok) setAvailability(res.data);
      setAvailabilityLoaded(true);
    });
  }, [loadBookings, router]);

  const selectedRoute = routes.find((r) => r.code === routeCode);
  const signedIn = user !== null;
  const tripResult = tripList?.routeCode === routeCode ? tripList.result : null;
  const trips = tripResult?.ok ? tripResult.data : [];
  const tripMessage = !selectedRoute
    ? "Choose a route to see scheduled departures."
    : !tripResult
      ? "Loading scheduled departures…"
      : !tripResult.ok
        ? tripResult.message
        : trips.length === 0
          ? "No upcoming departures are scheduled for this route."
          : null;

  useEffect(() => {
    if (!signedIn || !routeCode) return;

    const request = new AbortController();
    listBookableTrips(routeCode, request.signal).then((result) => {
      if (!request.signal.aborted) setTripList({ routeCode, result });
    });
    return () => request.abort();
  }, [signedIn, routeCode]);

  async function onAutoAssignRide(e: FormEvent) {
    e.preventDefault();
    setBookingMsg(null);
    setAssignedRide(null);
    setBookingBusy(true);
    const res = await autoAssignBooking({
      routeCode,
      partySize,
    });
    setBookingBusy(false);

    if (!res.ok) {
      setBookingMsg({ kind: "err", text: res.message });
      return;
    }

    setAssignedRide(res.data);
    setBookingMsg({
      kind: "ok",
      text: `Ride assigned! Vehicle ${res.data.vehicleCode} (${res.data.vehiclePlate}) · Ride code ${res.data.rideCode}.`,
    });
    loadBookings();
  }

  async function onCreateBooking(e: FormEvent) {
    e.preventDefault();
    setBookingMsg(null);
    if (!trips.some((trip) => trip.id === tripId)) {
      setBookingMsg({ kind: "err", text: "Choose a scheduled departure." });
      return;
    }
    setBookingBusy(true);
    const res = await createBooking({
      tripId,
      partySize,
    });
    setBookingBusy(false);

    if (!res.ok) {
      setBookingMsg({ kind: "err", text: res.message });
      return;
    }

    setBookingMsg({
      kind: "ok",
      text: `Seat request ${res.data.bookingCode} opened. The rank will confirm when the vehicle fills.`,
    });
    setTripId("");
    loadBookings();
  }

  async function onCancel(id: string) {
    const res = await cancelBooking(id);
    if (res.ok) {
      loadBookings();
    } else {
      setBookingMsg({ kind: "err", text: res.message });
    }
  }

  async function onPayWithBachs(bookingId: string) {
    setPayMsg(null);
    setPendingCheckout(null);
    setPayBusyId(bookingId);
    const res = await createBachsCheckout(bookingId);
    setPayBusyId(null);

    if (!res.ok) {
      setPayMsg({ kind: "err", text: res.message });
      return;
    }

    if (res.data.isSimulated) {
      setPendingCheckout(res.data);
      loadBookings();
      return;
    }

    if (res.data.checkoutUrl.startsWith("http")) {
      window.location.assign(res.data.checkoutUrl);
    }
  }

  async function onCompleteSandboxPayment(reference: string) {
    setPayMsg(null);
    const res = await simulateBachsComplete(reference);
    if (!res.ok) {
      setPayMsg({ kind: "err", text: res.message });
      return;
    }
    setPendingCheckout(null);
    setPayMsg({ kind: "ok", text: `Payment ${reference} completed. Receipt ready.` });
    loadBookings();
  }

  async function onSubmitFeedback(e: FormEvent) {
    e.preventDefault();
    setFbMsg(null);
    setFbBusy(true);
    const res = await submitFeedback({
      kind: fbKind,
      rating: fbRating ? Number(fbRating) : null,
      message: fbMessage.trim(),
      contact: fbContact.trim() || null,
    });
    setFbBusy(false);

    if (!res.ok) {
      setFbMsg({ kind: "err", text: res.message });
      return;
    }
    setFbMsg({ kind: "ok", text: "Feedback recorded. Thank you." });
    setFbMessage("");
    setFbContact("");
  }

  const nav = [
    { href: "/book", label: "Passenger dashboard" },
    { href: "/routes", label: "Route board" },
    { href: "/", label: "Public route board" },
  ];

  return (
    <AppShell scopeLabel="Passenger" nav={nav} user={user}>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.pageTitle} id="passenger-desk-title">Seat requests &amp; feedback</h1>
          <p className={styles.pageSub}>
            Request seats on a scheduled run, check your ride code, or send a note to the union office.
          </p>
        </div>
        {!user && authLoaded ? (
          <div className={styles.btnRow}>
            <Link
              href={`/signup${routeCode ? `?route=${encodeURIComponent(routeCode)}&seats=${partySize}` : ""}`}
              className={styles.btnSecondary}
            >
              Create account
            </Link>
            <Link
              href={`/signin${routeCode ? `?route=${encodeURIComponent(routeCode)}&seats=${partySize}` : ""}`}
              className={styles.btnPrimary}
            >
              Sign in to book
            </Link>
          </div>
        ) : null}
      </div>

      <div className={styles.tabBar} role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "book"}
          className={`${styles.tabBtn} ${tab === "book" ? styles.tabBtnActive : ""}`}
          onClick={() => setTab("book")}
        >
          Request a seat
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "mine"}
          className={`${styles.tabBtn} ${tab === "mine" ? styles.tabBtnActive : ""}`}
          onClick={() => setTab("mine")}
        >
          My requests ({bookings.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "feedback"}
          className={`${styles.tabBtn} ${tab === "feedback" ? styles.tabBtnActive : ""}`}
          onClick={() => setTab("feedback")}
        >
          Send feedback
        </button>
      </div>

      {tab === "book" ? (
        <div className={styles.splitGrid}>
          <div className={styles.card}>
            <div className={styles.cardTitle}>Open a seat request</div>
            {!user && authLoaded ? (
              <div className={styles.signInPrompt}>
                <p>Sign in or create a passenger account to place a seat request.</p>
                <div className={styles.btnRow}>
                  <Link
                    href={`/signin?route=${encodeURIComponent(routeCode)}&seats=${partySize}`}
                    className={styles.btnPrimary}
                  >
                    Sign in to continue
                  </Link>
                  <Link
                    href={`/signup?route=${encodeURIComponent(routeCode)}&seats=${partySize}`}
                    className={styles.btnSecondary}
                  >
                    Create account
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={manualMode ? onCreateBooking : onAutoAssignRide}>
                {bookingMsg ? (
                  <div
                    className={`${styles.alert} ${bookingMsg.kind === "ok" ? styles.alertOk : styles.alertError}`}
                    role={bookingMsg.kind === "err" ? "alert" : "status"}
                  >
                    {bookingMsg.text}
                  </div>
                ) : null}

                {assignedRide ? (
                  <div className={styles.boardingPass} role="region" aria-label="Assigned ride summary" style={{ marginBottom: "1rem" }}>
                    <div className={styles.boardingPassMeta} style={{ gridColumn: "1 / -1" }}>
                      <div className={styles.cardTitle}>
                        <span>Assigned vehicle: {assignedRide.vehicleCode} ({assignedRide.vehiclePlate})</span>
                        <span className={`${styles.badge} ${styles.badgeOk}`}>{assignedRide.rideCode}</span>
                      </div>
                      <p className={styles.pageSub}>
                        {assignedRide.routeCode} · {assignedRide.routeName} · Departs{" "}
                        {formatDateTime(assignedRide.startsAtUtc)} · {assignedRide.seatsRemaining} seat(s) left
                        {assignedRide.totalFareKobo !== null
                          ? ` · Total: ${formatNaira(assignedRide.totalFareKobo)}`
                          : ""}
                      </p>
                      <div className={styles.btnRow} style={{ marginTop: "0.75rem" }}>
                        <button
                          type="button"
                          className={styles.btnSecondary}
                          onClick={() => {
                            setPassBooking({
                              id: assignedRide.bookingId,
                              bookingCode: assignedRide.bookingCode,
                              passengerId: user?.id ?? "",
                              tripId: assignedRide.tripId,
                              tripCode: assignedRide.tripCode,
                              routeCode: assignedRide.routeCode,
                              vehicleCode: assignedRide.vehicleCode,
                              vehiclePlate: assignedRide.vehiclePlate,
                              farePerSeatKobo: assignedRide.farePerSeatKobo,
                              pickupStopId: null,
                              dropoffStopId: null,
                              partySize,
                              status: assignedRide.status,
                              rideCode: assignedRide.rideCode,
                              decisionReason: null,
                              createdAtUtc: new Date().toISOString(),
                            });
                            setTab("mine");
                          }}
                        >
                          Open Boarding Pass QR
                        </button>
                        <button
                          type="button"
                          className={styles.btnPrimary}
                          disabled={payBusyId === assignedRide.bookingId}
                          onClick={() => {
                            setTab("mine");
                            onPayWithBachs(assignedRide.bookingId);
                          }}
                        >
                          Pay with Bachs
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}

                <div className={styles.formGrid}>
                  <div className={styles.field}>
                    <label className={styles.label} htmlFor="bk-route">
                      Route
                    </label>
                    <select
                      id="bk-route"
                      className={styles.select}
                      value={routeCode}
                      onChange={(e) => {
                        setRouteCode(e.target.value);
                        setTripId("");
                        setAssignedRide(null);
                        setBookingMsg(null);
                      }}
                      disabled={bookingBusy || routes.length === 0}
                    >
                      {routes.length === 0 ? (
                        <option value="">Routes not posted yet</option>
                      ) : (
                        routes.map((r) => (
                          <option key={r.code} value={r.code}>
                            {r.code} · {r.name}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div className={styles.field}>
                    <label className={styles.label} htmlFor="bk-seats">
                      Seats
                    </label>
                    <select
                      id="bk-seats"
                      className={styles.select}
                      value={partySize}
                      onChange={(e) => setPartySize(Number(e.target.value))}
                    >
                      <option value={1}>1 seat</option>
                      <option value={2}>2 seats</option>
                      <option value={3}>3 seats</option>
                    </select>
                  </div>

                  {manualMode ? (
                    <div className={`${styles.field} ${styles.fieldFull}`}>
                      <label className={styles.label} htmlFor="bk-trip">
                        Scheduled departure
                      </label>
                      <select
                        id="bk-trip"
                        name="tripId"
                        className={styles.select}
                        value={tripId}
                        onChange={(e) => setTripId(e.target.value)}
                        aria-describedby={tripMessage ? "bk-trip-status" : undefined}
                        disabled={bookingBusy || trips.length === 0}
                        required
                      >
                        <option value="" disabled>Select a departure</option>
                        {trips.map((trip) => (
                          <option key={trip.id} value={trip.id}>
                            {formatDateTime(trip.startsAt)} · {trip.vehicleCode ?? trip.tripCode}
                            {trip.availableSeats ? ` (${trip.availableSeats} open)` : ""}
                            {trip.fareKobo ? ` · ${formatNaira(trip.fareKobo)}` : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}
                </div>

                {tripMessage ? (
                  <p id="bk-trip-status" className={styles.fieldHint} role="status">
                    {tripMessage}
                  </p>
                ) : trips.length > 0 ? (
                  <p className={styles.fieldHint} role="status">
                    {trips.length} scheduled ride(s) available — next departure{" "}
                    {formatDateTime(trips[0].startsAt)} ({trips[0].vehicleCode ?? trips[0].tripCode}
                    {trips[0].vehiclePlate ? ` · ${trips[0].vehiclePlate}` : ""} ·{" "}
                    {trips[0].availableSeats} open seat(s)
                    {trips[0].fareKobo ? ` · ${formatNaira(trips[0].fareKobo)}/seat` : ""}).
                  </p>
                ) : null}

                {selectedRoute ? (
                  <div className={styles.bookingRoute}>
                    <div className={styles.cardTitle}>Route sequence</div>
                    <RouteSequence route={selectedRoute} orientation="horizontal" compact />
                  </div>
                ) : null}

                <div className={styles.formActions}>
                  <button
                    type="submit"
                    className={styles.btnPrimary}
                    disabled={bookingBusy || trips.length === 0}
                  >
                    {bookingBusy
                      ? "Assigning ride…"
                      : manualMode
                        ? "Request seat"
                        : "Assign available ride"}
                  </button>
                  <button
                    type="button"
                    className={styles.btnSecondary}
                    onClick={() => setManualMode((m) => !m)}
                  >
                    {manualMode ? "Auto-assign ride" : "Pick specific departure"}
                  </button>
                </div>
              </form>
            )}
          </div>

          <aside>
            <div className={styles.card}>
              <div className={styles.cardTitle}>Vehicles on shift right now</div>
              {availability && availability.items.length > 0 ? (
                <div className={styles.tableWrap} role="region" aria-label="Vehicle availability" tabIndex={0}>
                  <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Category</th>
                      <th className={styles.num}>Available</th>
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
                <p className={styles.empty}>
                  {availabilityMessage(availabilityLoaded, availability)}
                </p>
              )}
            </div>
          </aside>
        </div>
      ) : null}

      {tab === "mine" ? (
        <div className={styles.card}>
          <div className={styles.cardTitle}>
            <span>My seat requests</span>
            <div className={styles.btnRow}>
              {user ? <LiveBadge connected={connected} /> : null}
              <button type="button" className={styles.btnSecondary} onClick={loadBookings}>
                Refresh
              </button>
            </div>
          </div>

          {payMsg ? (
            <div
              className={`${styles.alert} ${payMsg.kind === "ok" ? styles.alertOk : styles.alertError}`}
              role={payMsg.kind === "err" ? "alert" : "status"}
            >
              {payMsg.text}
            </div>
          ) : null}

          {pendingCheckout ? (
            <div className={styles.boardingPass} role="region" aria-label="Bachs sandbox checkout">
              <div className={styles.boardingPassMeta} style={{ gridColumn: "1 / -1" }}>
                <div className={styles.cardTitle}>
                  <span>Bachs Sandbox Checkout (Demo Mode)</span>
                  <button
                    type="button"
                    className={styles.btnSecondary}
                    onClick={() => setPendingCheckout(null)}
                  >
                    Dismiss
                  </button>
                </div>
                <p>
                  Reference <span className={styles.mono}>{pendingCheckout.reference}</span> · Amount:{" "}
                  <strong>{formatNaira(pendingCheckout.amountKobo)}</strong>
                </p>
                <div className={styles.btnRow}>
                  <button
                    type="button"
                    className={styles.btnPrimary}
                    onClick={() => onCompleteSandboxPayment(pendingCheckout.reference)}
                  >
                    Complete sandbox payment
                  </button>
                </div>
              </div>
            </div>
          ) : null}
          {!user ? (
            <div className={styles.empty}>Sign in to view your seat requests.</div>
          ) : loadingBookings ? (
            <div className={styles.empty}>Loading…</div>
          ) : bookings.length === 0 ? (
            <div className={styles.empty}>No seat requests yet.</div>
          ) : (
            <div className={styles.tableWrap} role="region" aria-label="My seat requests" tabIndex={0}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Booking</th>
                    <th>Status</th>
                    <th>Assigned vehicle</th>
                    <th>Ride code</th>
                    <th className={styles.num}>Seats</th>
                    <th className={styles.num}>Fare</th>
                    <th>Requested</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {bookings.map((b) => {
                    const paid = payments.find(
                      (p) => p.bookingId === b.id && p.status === "SUCCESSFUL",
                    );
                    const canPay =
                      !paid && (b.status === "REQUESTED" || b.status === "CONFIRMED");

                    return (
                      <tr key={b.id}>
                        <td className={styles.mono}>{b.bookingCode}</td>
                        <td>
                          <span className={statusBadgeClass(b.status)}>{b.status}</span>
                          {paid ? (
                            <span
                              className={`${styles.badge} ${styles.badgeOk}`}
                              style={{ marginInlineStart: "0.35rem" }}
                            >
                              Paid
                            </span>
                          ) : null}
                        </td>
                        <td className={styles.mono}>
                          {b.vehicleCode
                            ? `${b.vehicleCode}${b.vehiclePlate ? ` · ${b.vehiclePlate}` : ""}`
                            : "—"}
                        </td>
                        <td className={styles.mono}>{b.rideCode ?? "—"}</td>
                        <td className={styles.num}>{b.partySize}</td>
                        <td className={styles.num}>
                          {b.farePerSeatKobo ? formatNaira(b.farePerSeatKobo * b.partySize) : "—"}
                        </td>
                        <td>{formatDateTime(b.createdAtUtc)}</td>
                        <td>
                          <div className={styles.btnRow}>
                            {b.status === "CONFIRMED" && b.rideCode ? (
                              <button
                                type="button"
                                className={styles.btnSecondary}
                                onClick={() => {
                                  setPassBooking(b);
                                  setCopiedCode(false);
                                }}
                              >
                                Boarding pass
                              </button>
                            ) : null}
                            {paid ? (
                              <button
                                type="button"
                                className={styles.btnSecondary}
                                onClick={() => setReceiptPayment(paid)}
                              >
                                Receipt
                              </button>
                            ) : canPay ? (
                              <button
                                type="button"
                                className={styles.btnPrimary}
                                disabled={payBusyId === b.id}
                                onClick={() => onPayWithBachs(b.id)}
                              >
                                {payBusyId === b.id ? "Starting…" : "Pay with Bachs"}
                              </button>
                            ) : null}
                            {canCancelBooking(b.status) ? (
                              <button
                                type="button"
                                className={styles.btnDanger}
                                onClick={() => onCancel(b.id)}
                              >
                                Cancel
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {passBooking && passBooking.rideCode ? (
            <div className={styles.boardingPass} role="region" aria-label="Digital boarding pass">
              <div className={styles.boardingPassQr}>
                <QrCodeSvg
                  value={buildBoardingPassPayload(passBooking.bookingCode, passBooking.rideCode)}
                  size={160}
                  label={`QR boarding pass for ${passBooking.bookingCode}`}
                />
              </div>
              <div className={styles.boardingPassMeta}>
                <div className={styles.cardTitle}>
                  <span>Digital boarding pass</span>
                  <button
                    type="button"
                    className={styles.btnSecondary}
                    onClick={() => setPassBooking(null)}
                  >
                    Close
                  </button>
                </div>
                <div className={styles.rideCodeBig}>{passBooking.rideCode}</div>
                <p>
                  Booking <span className={styles.mono}>{passBooking.bookingCode}</span> ·{" "}
                  <strong>{passBooking.partySize}</strong> seat{passBooking.partySize === 1 ? "" : "s"} ·{" "}
                  <span className={statusBadgeClass(passBooking.status)}>{passBooking.status}</span>
                </p>
                <p className={styles.pageSub}>
                  Show this QR code or ride code to your driver or rank operator when boarding.
                </p>
                <div className={styles.btnRow}>
                  <button
                    type="button"
                    className={styles.btnSecondary}
                    onClick={() => {
                      navigator.clipboard?.writeText(passBooking.rideCode ?? "");
                      setCopiedCode(true);
                    }}
                  >
                    {copiedCode ? "Ride code copied" : "Copy ride code"}
                  </button>
                  <button
                    type="button"
                    className={styles.btnSecondary}
                    onClick={() => window.print()}
                  >
                    Print pass
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {receiptPayment ? (
            <div className={styles.boardingPass} role="region" aria-label="Payment receipt">
              <div className={styles.boardingPassMeta} style={{ gridColumn: "1 / -1" }}>
                <div className={styles.cardTitle}>
                  <span>Payment receipt</span>
                  <button
                    type="button"
                    className={styles.btnSecondary}
                    onClick={() => setReceiptPayment(null)}
                  >
                    Close
                  </button>
                </div>
                <div className={styles.rideCodeBig}>{formatNaira(receiptPayment.amountKobo)}</div>
                <p>
                  Booking <span className={styles.mono}>{receiptPayment.bookingCode}</span> · Ref{" "}
                  <span className={styles.mono}>{receiptPayment.reference ?? "—"}</span> · Method:{" "}
                  <strong>{receiptPayment.method}</strong> · Recorded{" "}
                  {formatDateTime(receiptPayment.recordedAtUtc)}
                </p>
                <div className={styles.btnRow}>
                  <button type="button" className={styles.btnSecondary} onClick={() => window.print()}>
                    Print receipt
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {tab === "feedback" ? (
        <div className={`${styles.card} ${styles.feedbackCard}`}>
          <div className={styles.cardTitle}>Send feedback to the union office</div>
          <p className={`${styles.pageSub} ${styles.formIntro}`}>
            Anonymous by default — add contact details only if you want a follow-up.
          </p>

          {fbMsg ? (
            <div
              className={`${styles.alert} ${fbMsg.kind === "ok" ? styles.alertOk : styles.alertError}`}
            >
              {fbMsg.text}
            </div>
          ) : null}

          <form onSubmit={onSubmitFeedback}>
            <div className={styles.formGrid}>
              <div className={styles.field}>
                <label className={styles.label} htmlFor="fb-kind">
                  Kind
                </label>
                <select
                  id="fb-kind"
                  className={styles.select}
                  value={fbKind}
                  onChange={(e) =>
                    setFbKind(e.target.value as "COMPLAINT" | "SUGGESTION" | "PRAISE")
                  }
                >
                  <option value="SUGGESTION">Suggestion</option>
                  <option value="COMPLAINT">Complaint</option>
                  <option value="PRAISE">Praise</option>
                </select>
              </div>

              <div className={styles.field}>
                <label className={styles.label} htmlFor="fb-rating">
                  Rating (1–5)
                </label>
                <select
                  id="fb-rating"
                  className={styles.select}
                  value={fbRating}
                  onChange={(e) => setFbRating(e.target.value)}
                >
                  <option value="5">5 — Very good</option>
                  <option value="4">4 — Good</option>
                  <option value="3">3 — Fair</option>
                  <option value="2">2 — Poor</option>
                  <option value="1">1 — Unacceptable</option>
                </select>
              </div>

              <div className={`${styles.field} ${styles.fieldFull}`}>
                <label className={styles.label} htmlFor="fb-msg">
                  Message
                </label>
                <textarea
                  id="fb-msg"
                  required
                  className={styles.textarea}
                  placeholder="Share what happened on the route or at the rank…"
                  value={fbMessage}
                  onChange={(e) => setFbMessage(e.target.value)}
                />
              </div>

              <div className={`${styles.field} ${styles.fieldFull}`}>
                <label className={styles.label} htmlFor="fb-contact">
                  Optional contact (phone or email)
                </label>
                <input
                  id="fb-contact"
                  className={styles.input}
                  placeholder="Leave blank to stay anonymous"
                  value={fbContact}
                  onChange={(e) => setFbContact(e.target.value)}
                />
              </div>
            </div>

            <div className={styles.formActions}>
              <button type="submit" className={styles.btnPrimary} disabled={fbBusy}>
                {fbBusy ? "Sending…" : "Submit feedback"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </AppShell>
  );
}
