"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/app/AppShell";
import { LiveBadge } from "@/components/app/LiveBadge";
import { QrCodeSvg } from "@/components/QrCodeSvg";
import { useTransitStream } from "@/components/app/useTransitStream";
import { dashboardPathFor, isStaffRole } from "@/lib/auth-validation";
import { availabilityMessage, canCancelBooking } from "@/lib/booking-state";
import { buildBoardingPassPayload } from "@/lib/qr-svg";
import { FUNAAB_STOPS } from "@/lib/funaab-router";
import styles from "@/components/app/framed-sheet.module.css";
import {
  autoAssignBooking,
  cancelBooking,
  createBachsCheckout,
  formatDateTime,
  formatNaira,
  getAvailability,
  getMe,
  getVehicleBoard,
  listMyBookings,
  listMyPayments,
  simulateBachsComplete,
  submitFeedback,
  type AutoAssignBookingResponse,
  type AvailabilityResponse,
  type BachsCheckoutResponse,
  type BookingItem,
  type MyPaymentItem,
  type UserSession,
  type VehicleBoardClassItem,
} from "@/lib/app-api";
import type { Route } from "@/lib/schemas";

type VehicleChoice = "KEKE" | "CAB" | "SHUTTLE";
type TimingPreset = "now" | "15" | "30" | "45" | "60" | "custom";

interface Props {
  routes: Route[];
  initialVehicle?: string;
  initialRoute?: string;
  initialSeats?: string;
  initialWhen?: string;
}

function parseVehicle(raw?: string): VehicleChoice {
  const upper = raw?.trim().toUpperCase();
  if (upper === "CAB" || upper === "SHUTTLE") return upper;
  return "KEKE";
}

function parseWhen(raw?: string): TimingPreset {
  if (raw === "15" || raw === "30" || raw === "45" || raw === "60") return raw;
  return "now";
}

function formatCountdown(targetIso: string | null | undefined, nowMs: number): string {
  if (!targetIso) return "—";
  const diffSec = Math.floor((new Date(targetIso).getTime() - nowMs) / 1000);
  if (diffSec <= 0) return "Departing now";
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hrs}h ${String(remMins).padStart(2, "0")}m`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function computeScheduledIso(preset: TimingPreset, customTime: string): string | null {
  if (preset === "now") return null;
  if (preset === "custom") {
    if (!customTime) return null;
    const [hh, mm] = customTime.split(":").map(Number);
    if (Number.isNaN(hh) || Number.isNaN(mm)) return null;
    const target = new Date();
    target.setHours(hh, mm, 0, 0);
    if (target.getTime() < Date.now() - 60_000) {
      target.setDate(target.getDate() + 1);
    }
    return target.toISOString();
  }
  const mins = Number(preset);
  return new Date(Date.now() + mins * 60_000).toISOString();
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

export function BookingClient({
  initialVehicle,
  initialSeats,
  initialWhen,
}: Props) {
  const router = useRouter();
  const [user, setUser] = useState<UserSession | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [tab, setTab] = useState<"book" | "mine" | "feedback">("book");
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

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

  // Vehicle-first booking state
  const [vehicleCategory, setVehicleCategory] = useState<VehicleChoice>(parseVehicle(initialVehicle));
  const [vehicleBoard, setVehicleBoard] = useState<VehicleBoardClassItem[]>([]);
  const [destinationLocation, setDestinationLocation] = useState<string>("");
  const [preferredTripId, setPreferredTripId] = useState<string | null>(null);
  const [timingPreset, setTimingPreset] = useState<TimingPreset>(parseWhen(initialWhen));
  const [customTime, setCustomTime] = useState<string>(() => {
    const d = new Date(Date.now() + 20 * 60_000);
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  });
  const parsedSeats = Number(initialSeats);
  const [partySize, setPartySize] = useState(
    Number.isFinite(parsedSeats) && parsedSeats >= 1 && parsedSeats <= 8 ? parsedSeats : 1,
  );
  const [bookingMsg, setBookingMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [assignedRide, setAssignedRide] = useState<AutoAssignBookingResponse | null>(null);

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

  const refreshBoard = useCallback(() => {
    getVehicleBoard().then((res) => {
      if (res.ok) setVehicleBoard(res.data);
    });
  }, []);

  const { connected } = useTransitStream(["bookings", "payments", "trips"], () => {
    loadBookings();
    refreshBoard();
  }, Boolean(user));

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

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
    refreshBoard();
  }, [loadBookings, refreshBoard, router]);

  const maxSeats = vehicleCategory === "SHUTTLE" ? 8 : 4;
  const clampedSeats = Math.min(partySize, maxSeats);
  const selectedClass = vehicleBoard.find((c) => c.category === vehicleCategory);
  const locationFares = selectedClass?.locationFares ?? [];
  const matchedLocationFare = destinationLocation
    ? locationFares.find((lf) => lf.location.toLowerCase() === destinationLocation.toLowerCase())
    : undefined;
  const extraCustomLocations = locationFares.filter(
    (lf) => !FUNAAB_STOPS.some((s) => s.name.toLowerCase() === lf.location.toLowerCase()),
  );
  const loadingVehicles = (selectedClass?.loadingVehicles ?? []).filter(
    (v) => v.seatsRemaining >= clampedSeats,
  );
  const unitFareKobo = matchedLocationFare?.fareKobo ?? selectedClass?.fareKobo ?? null;
  const estimatedTotalKobo = unitFareKobo ? unitFareKobo * clampedSeats : null;

  async function onAutoAssignRide(e: FormEvent) {
    e.preventDefault();
    setBookingMsg(null);
    setAssignedRide(null);
    setBookingBusy(true);
    const scheduledForUtc = computeScheduledIso(timingPreset, customTime);
    const res = await autoAssignBooking({
      vehicleCategory,
      partySize: clampedSeats,
      preferredTripId: timingPreset === "now" ? preferredTripId : null,
      scheduledForUtc,
      destinationLocation: destinationLocation || null,
    });
    setBookingBusy(false);

    if (!res.ok) {
      setBookingMsg({ kind: "err", text: res.message });
      return;
    }

    setAssignedRide(res.data);
    setBookingMsg({
      kind: "ok",
      text: `Ride confirmed! Vehicle ${res.data.vehicleCode} (${res.data.vehiclePlate}) · Ride code ${res.data.rideCode}.`,
    });
    loadBookings();
    refreshBoard();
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
    { href: "/#fares", label: "Vehicle fares" },
    { href: "/", label: "Public home" },
  ];

  return (
    <AppShell scopeLabel="Passenger" nav={nav} user={user}>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.pageTitle} id="passenger-desk-title">Board a ride &amp; feedback</h1>
          <p className={styles.pageSub}>
            Pick your vehicle type, choose a live loading vehicle or departure time, pay, and go board at the park.
          </p>
        </div>
        {!user && authLoaded ? (
          <div className={styles.btnRow}>
            <Link
              href={`/signup?vehicle=${vehicleCategory}&seats=${clampedSeats}&when=${timingPreset}`}
              className={styles.btnSecondary}
            >
              Create account
            </Link>
            <Link
              href={`/signin?vehicle=${vehicleCategory}&seats=${clampedSeats}&when=${timingPreset}`}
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
          Board a ride
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "mine"}
          className={`${styles.tabBtn} ${tab === "mine" ? styles.tabBtnActive : ""}`}
          onClick={() => setTab("mine")}
        >
          My rides ({bookings.length})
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
            <div className={styles.cardTitle}>1. Pick vehicle, timing &amp; live bay</div>
            {!user && authLoaded ? (
              <div className={styles.signInPrompt}>
                <p>Sign in or create a passenger account to book and pay for a ride.</p>
                <div className={styles.btnRow}>
                  <Link
                    href={`/signin?vehicle=${vehicleCategory}&seats=${clampedSeats}&when=${timingPreset}`}
                    className={styles.btnPrimary}
                  >
                    Sign in to continue
                  </Link>
                  <Link
                    href={`/signup?vehicle=${vehicleCategory}&seats=${clampedSeats}&when=${timingPreset}`}
                    className={styles.btnSecondary}
                  >
                    Create account
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={onAutoAssignRide}>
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
                        <span>
                          Assigned: {assignedRide.vehicleCode} ({assignedRide.vehiclePlate})
                        </span>
                        <span className={`${styles.badge} ${styles.badgeOk}`}>{assignedRide.rideCode}</span>
                      </div>
                      <p className={styles.pageSub}>
                        {assignedRide.assignmentMode === "SELECTED_LOADING_VEHICLE"
                          ? "Selected live loading vehicle"
                          : assignedRide.assignmentMode === "FILLING_LOADING_VEHICLE"
                            ? "Pooled into almost-full loading vehicle"
                            : "Assigned next free driver in FIFO queue"}{" "}
                        · {assignedRide.seatsRemaining} seat(s) left ·{" "}
                        <strong>
                          Boarding countdown: {formatCountdown(assignedRide.boardingDeadlineUtc ?? assignedRide.startsAtUtc, nowMs)}
                        </strong>
                        {assignedRide.totalFareKobo !== null
                          ? ` · Total: ${formatNaira(assignedRide.totalFareKobo)}`
                          : ""}
                      </p>
                      <div className={styles.btnRow} style={{ marginTop: "0.75rem" }}>
                        <button
                          type="button"
                          className={styles.btnPrimary}
                          disabled={payBusyId === assignedRide.bookingId}
                          onClick={() => {
                            setTab("mine");
                            onPayWithBachs(assignedRide.bookingId);
                          }}
                        >
                          {assignedRide.totalFareKobo !== null
                            ? `Pay ${formatNaira(assignedRide.totalFareKobo)} now`
                            : "Pay with Bachs"}
                        </button>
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
                              vehicleCategory: assignedRide.vehicleCategory,
                              farePerSeatKobo: assignedRide.farePerSeatKobo,
                              pickupStopId: null,
                              dropoffStopId: null,
                              partySize: clampedSeats,
                              status: assignedRide.status,
                              rideCode: assignedRide.rideCode,
                              decisionReason: null,
                              createdAtUtc: new Date().toISOString(),
                              tripStartsAtUtc: assignedRide.startsAtUtc,
                              boardingDeadlineUtc: assignedRide.boardingDeadlineUtc ?? assignedRide.startsAtUtc,
                            });
                            setTab("mine");
                          }}
                        >
                          Open Boarding Pass QR
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}

                <div className={styles.formGrid}>
                  <div className={styles.field}>
                    <label className={styles.label} htmlFor="bk-vehicle">
                      Vehicle type
                    </label>
                    <select
                      id="bk-vehicle"
                      className={styles.select}
                      value={vehicleCategory}
                      onChange={(e) => {
                        const next = e.target.value as VehicleChoice;
                        setVehicleCategory(next);
                        setDestinationLocation("");
                        setPreferredTripId(null);
                        setAssignedRide(null);
                        setBookingMsg(null);
                      }}
                      disabled={bookingBusy}
                    >
                      {(["KEKE", "CAB", "SHUTTLE"] as const).map((cat) => {
                        const info = vehicleBoard.find((c) => c.category === cat);
                        const label = cat === "KEKE" ? "Keke (4 seats)" : cat === "CAB" ? "Cab (4 seats)" : "Shuttle (8 seats · 2+3+3)";
                        return (
                          <option key={cat} value={cat}>
                            {label} {info?.fareKobo ? `· ${formatNaira(info.fareKobo)}/seat` : ""}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div className={styles.field}>
                    <label className={styles.label} htmlFor="bk-seats">
                      Seats
                    </label>
                    <select
                      id="bk-seats"
                      className={styles.select}
                      value={clampedSeats}
                      onChange={(e) => {
                        setPartySize(Number(e.target.value));
                        setPreferredTripId(null);
                      }}
                    >
                      {Array.from({ length: maxSeats }, (_, idx) => idx + 1).map((n) => (
                        <option key={n} value={n}>
                          {n} seat{n === 1 ? "" : "s"}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className={styles.field}>
                    <label className={styles.label} htmlFor="bk-location">
                      Destination / location
                    </label>
                    <select
                      id="bk-location"
                      className={styles.select}
                      value={destinationLocation}
                      onChange={(e) => setDestinationLocation(e.target.value)}
                    >
                      <option value="">
                        Standard campus ride
                        {selectedClass?.fareKobo ? ` (${formatNaira(selectedClass.fareKobo)}/seat)` : ""}
                      </option>
                      {FUNAAB_STOPS.map((stop) => {
                        const override = locationFares.find(
                          (lf) => lf.location.toLowerCase() === stop.name.toLowerCase(),
                        );
                        const priceKobo = override?.fareKobo ?? selectedClass?.fareKobo ?? null;
                        return (
                          <option key={stop.code} value={stop.name}>
                            {stop.name}
                            {priceKobo ? ` (${formatNaira(priceKobo)}/seat${override ? " · special" : ""})` : ""}
                          </option>
                        );
                      })}
                      {extraCustomLocations.map((lf) => (
                        <option key={lf.location} value={lf.location}>
                          {lf.location} ({formatNaira(lf.fareKobo)}/seat · special)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className={styles.field}>
                    <label className={styles.label} htmlFor="bk-timing">
                      Departure timing
                    </label>
                    <select
                      id="bk-timing"
                      className={styles.select}
                      value={timingPreset}
                      onChange={(e) => {
                        setTimingPreset(e.target.value as TimingPreset);
                        setPreferredTripId(null);
                      }}
                    >
                      <option value="now">Board now (10 min loading window)</option>
                      <option value="15">Schedule in 15 minutes</option>
                      <option value="30">Schedule in 30 minutes</option>
                      <option value="45">Schedule in 45 minutes</option>
                      <option value="60">Schedule in 1 hour</option>
                      <option value="custom">Custom time today</option>
                    </select>
                  </div>

                  {timingPreset === "custom" ? (
                    <div className={styles.field}>
                      <label className={styles.label} htmlFor="bk-custom-time">
                        Pick time
                      </label>
                      <input
                        id="bk-custom-time"
                        type="time"
                        className={styles.input}
                        value={customTime}
                        onChange={(e) => setCustomTime(e.target.value)}
                        required
                      />
                    </div>
                  ) : null}
                </div>

                {timingPreset === "now" ? (
                  <div className={styles.bookingRoute}>
                    <div className={styles.cardTitle}>
                      <span>2. Live loading {vehicleCategory.toLowerCase()}s at the park</span>
                      <span className={styles.mono}>
                        {selectedClass ? `${selectedClass.freeVehiclesInQueue} free in queue` : ""}
                      </span>
                    </div>
                    <div className={styles.btnRow} style={{ flexWrap: "wrap", gap: "0.5rem" }}>
                      <button
                        type="button"
                        className={preferredTripId === null ? styles.btnPrimary : styles.btnSecondary}
                        onClick={() => setPreferredTripId(null)}
                      >
                        Auto-pick best loading / next driver (FIFO)
                      </button>
                      {loadingVehicles.map((lv) => (
                        <button
                          key={lv.tripId}
                          type="button"
                          className={preferredTripId === lv.tripId ? styles.btnPrimary : styles.btnSecondary}
                          onClick={() => setPreferredTripId(lv.tripId)}
                        >
                          {lv.vehicleCode} ({lv.vehiclePlate}) · {lv.seatsTaken}/{lv.capacity} filled · {formatCountdown(lv.startsAtUtc, nowMs)}
                        </button>
                      ))}
                    </div>
                    {loadingVehicles.length === 0 ? (
                      <p className={styles.fieldHint} style={{ marginTop: "0.5rem" }}>
                        No {vehicleCategory.toLowerCase()} is currently loading — confirming will dispatch the next free driver in FIFO queue with a 10-minute boarding window.
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <p className={styles.fieldHint} role="status">
                    Scheduled ride: a free {vehicleCategory.toLowerCase()} driver will be reserved for your selected departure time.
                  </p>
                )}

                <div className={styles.formActions}>
                  <button
                    type="submit"
                    className={styles.btnPrimary}
                    disabled={bookingBusy}
                  >
                    {bookingBusy
                      ? "Confirming ride…"
                      : estimatedTotalKobo !== null
                        ? `Confirm & proceed to pay (${formatNaira(estimatedTotalKobo)})`
                        : "Confirm & assign ride"}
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
            <span>My rides</span>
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
                    <th>Boarding</th>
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
                        <td>
                          {b.status === "CONFIRMED" && (b.boardingDeadlineUtc || b.tripStartsAtUtc)
                            ? formatCountdown(b.boardingDeadlineUtc ?? b.tripStartsAtUtc, nowMs)
                            : formatDateTime(b.createdAtUtc)}
                        </td>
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
