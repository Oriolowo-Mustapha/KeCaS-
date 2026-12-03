"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { AppShell } from "@/components/app/AppShell";
import { LiveBadge } from "@/components/app/LiveBadge";
import { TabPanel } from "@/components/ui/MotionPrimitives";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { useTransitStream } from "@/components/app/useTransitStream";
import { dashboardPathFor, isStaffRole } from "@/lib/auth-validation";
import { availabilityMessage, bookingStatusLabel, canCancelBooking } from "@/lib/booking-state";
import { RideDocumentDialog, type RideDocument } from "./RideDocumentDialog";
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
  getPublicStops,
  getVehicleBoard,
  listMyBookings,
  listScheduledRides,
  listMyPayments,
  simulateBachsComplete,
  submitFeedback,
  type AutoAssignBookingResponse,
  type ScheduledRideItem,
  type AvailabilityResponse,
  type BachsCheckoutResponse,
  type BookingItem,
  type MyPaymentItem,
  type PublicStopItem,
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

function formatHoldCountdown(createdAtIso: string, nowMs: number): string | null {
  const expiresAt = new Date(createdAtIso).getTime() + 3 * 60_000;
  const diffSec = Math.floor((expiresAt - nowMs) / 1000);
  if (diffSec <= 0) return "Hold expiring…";
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function playPassengerChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.16);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
  } catch {
    // Ignore audio context errors.
  }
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
  const [rideDocument, setRideDocument] = useState<RideDocument | null>(null);
  const [pendingCheckout, setPendingCheckout] = useState<BachsCheckoutResponse | null>(null);
  const [payBusyId, setPayBusyId] = useState<string | null>(null);
  const [payMsg, setPayMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Vehicle-first booking state
  const [vehicleCategory, setVehicleCategory] = useState<VehicleChoice>(parseVehicle(initialVehicle));
  const [vehicleBoard, setVehicleBoard] = useState<VehicleBoardClassItem[]>([]);
  const [publicStops, setPublicStops] = useState<PublicStopItem[]>([]);
  const [pickupStopId, setPickupStopId] = useState<string>("");
  const [destinationLocation, setDestinationLocation] = useState<string>("");
  const [timingPreset, setTimingPreset] = useState<TimingPreset>(parseWhen(initialWhen));
  const [waitingForVehicle, setWaitingForVehicle] = useState<VehicleChoice | null>(null);
  const [waitlistAlert, setWaitlistAlert] = useState<string | null>(null);
  const [ratedBookings, setRatedBookings] = useState<Record<string, number>>({});
  const [ratingBusyId, setRatingBusyId] = useState<string | null>(null);
  const [customTime, setCustomTime] = useState<string>(() => {
    const d = new Date(Date.now() + 20 * 60_000);
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  });
  const parsedSeats = Number(initialSeats);
  const [partySize, setPartySize] = useState(
    Number.isFinite(parsedSeats) && parsedSeats >= 1 && parsedSeats <= 8 ? parsedSeats : 1,
  );
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [assignedRide, setAssignedRide] = useState<AutoAssignBookingResponse | null>(null);
  const [scheduledRides, setScheduledRides] = useState<ScheduledRideItem[]>([]);
  const [scheduleMessage, setScheduleMessage] = useState<string | null>(null);
  const focusAssignedDriver = useCallback((heading: HTMLHeadingElement | null) => {
    heading?.focus();
  }, []);

  // Feedback form state
  const [fbKind, setFbKind] = useState<"COMPLAINT" | "SUGGESTION" | "PRAISE">("SUGGESTION");
  const [fbRating, setFbRating] = useState<string>("5");
  const [fbMessage, setFbMessage] = useState("");
  const [fbContact, setFbContact] = useState("");
  const [fbMsg, setFbMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [fbBusy, setFbBusy] = useState(false);

  const loadBookings = useCallback(async () => {
    setLoadingBookings(true);
    const [res, payRes, scheduledRes] = await Promise.all([listMyBookings(1, 30), listMyPayments(), listScheduledRides()]);
    setLoadingBookings(false);
    if (res.ok) setBookings(res.data.items);
    if (payRes.ok) setPayments(payRes.data);
    if (scheduledRes.ok) setScheduledRides(scheduledRes.data);
  }, []);

  const refreshBoard = useCallback(() => {
    getVehicleBoard().then((res) => {
      if (res.ok) {
        setVehicleBoard(res.data);
        if (waitingForVehicle) {
          const target = res.data.find((c) => c.category === waitingForVehicle);
          const hasRoom = Boolean(
            target &&
              (target.freeVehiclesInQueue > 0 ||
                target.loadingVehicles.some((v) => v.seatsRemaining >= partySize)),
          );
          if (hasRoom) {
            setWaitingForVehicle(null);
            setWaitlistAlert(`A ${waitingForVehicle.toLowerCase()} is now available at the park!`);
            playPassengerChime();
          }
        }
      }
    });
  }, [waitingForVehicle, partySize]);

  const { connected } = useTransitStream(["bookings", "payments", "trips", "shifts"], () => {
    loadBookings();
    refreshBoard();
  }, Boolean(user));

  const hasPendingRide = scheduledRides.some((ride) => ride.status === "PENDING");
  useEffect(() => {
    if (!user || !hasPendingRide) return;
    const timer = setInterval(loadBookings, 30_000);
    return () => clearInterval(timer);
  }, [user, hasPendingRide, loadBookings]);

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
    getPublicStops().then((res) => {
      if (res.ok && res.data.items.length > 0) {
        setPublicStops(res.data.items);
        const defaultRank = res.data.items.find((s) => s.isRank) ?? res.data.items[0];
        setPickupStopId((cur) => cur || defaultRank.id);
      }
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
  const unitFareKobo = matchedLocationFare?.fareKobo ?? selectedClass?.fareKobo ?? null;
  const estimatedTotalKobo = unitFareKobo ? unitFareKobo * clampedSeats : null;

  async function onAutoAssignRide(e: FormEvent) {
    e.preventDefault();
    if (!user || bookingBusy || assignedRide) return;

    setBookingError(null);
    setWaitlistAlert(null);
    setBookingBusy(true);
    const scheduledForUtc = computeScheduledIso(timingPreset, customTime);
    if (timingPreset !== "now" && scheduledForUtc === null) {
      setBookingError("Choose a valid pickup time.");
      setBookingBusy(false);
      return;
    }
    const matchedDropoff = destinationLocation
      ? publicStops.find(
          (s) =>
            s.name.toLowerCase() === destinationLocation.toLowerCase() ||
            s.code.toLowerCase() === destinationLocation.toLowerCase(),
        )
      : undefined;
    const res = await autoAssignBooking({
      vehicleCategory,
      partySize: clampedSeats,
      pickupStopId: pickupStopId || null,
      dropoffStopId: matchedDropoff?.id ?? null,
      scheduledForUtc,
      destinationLocation: destinationLocation || null,
    });
    setBookingBusy(false);

    if (!res.ok) {
      setBookingError(res.message);
      return;
    }

    if ("bookingId" in res.data) {
      setAssignedRide(res.data);
    } else {
      setScheduleMessage("Scheduled. We’ll look for a driver at your pickup time.");
      const scheduled = res.data;
      setScheduledRides((current) => [scheduled, ...current]);
      setTab("mine");
    }
    loadBookings();
    refreshBoard();
  }

  async function onQuickRate(booking: BookingItem, rating: number) {
    if (ratingBusyId) return;
    setRatingBusyId(booking.id);
    const res = await submitFeedback({
      tripId: booking.tripId,
      kind: "RATING",
      rating,
      message: `Quick ride rating (${rating}/5)`,
    });
    setRatingBusyId(null);
    if (res.ok) {
      setRatedBookings((prev) => ({ ...prev, [booking.id]: rating }));
    } else {
      setPayMsg({ kind: "err", text: res.message });
    }
  }

  function onRebook(booking: BookingItem) {
    const cat = booking.vehicleCategory?.toUpperCase();
    if (cat === "CAB" || cat === "SHUTTLE" || cat === "KEKE") {
      setVehicleCategory(cat);
    }
    setPartySize(booking.partySize || 1);
    setAssignedRide(null);
    setBookingError(null);
    setTab("book");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function onCancel(id: string) {
    const res = await cancelBooking(id);
    if (res.ok) {
      loadBookings();
    } else {
      setBookingError(res.message);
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
            Choose your ride details and KeCaS will assign a driver. Then pay and board at the park.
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
          My rides ({bookings.length + scheduledRides.length})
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

      <TabPanel motionKey={tab}>
      {tab === "book" ? (
        <div className={styles.splitGrid}>
          <div className={styles.card}>
            {!assignedRide ? <h2 id="ride-details-title" className={styles.cardTitle}>Ride details</h2> : null}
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
            ) : assignedRide ? (
              <motion.div
                className={styles.boardingPass}
                role="region"
                aria-label="Assigned ride summary"
                style={{ marginBottom: "1rem" }}
                initial={{ opacity: 0, scale: 0.98, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              >
                <div className={styles.boardingPassMeta} style={{ gridColumn: "1 / -1" }}>
                  <div className={styles.cardTitle}>
                    <h2 tabIndex={-1} ref={focusAssignedDriver}>
                      {assignedRide.driverFirstName ? `Your driver is ${assignedRide.driverFirstName}` : "Driver assigned"}
                    </h2>
                  </div>
                  <p className={styles.pageSub}>
                    Vehicle {assignedRide.vehicleCode} ({assignedRide.vehiclePlate}) ·{" "}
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
                      onClick={() => setAssignedRide(null)}
                    >
                      Book another ride
                    </button>
                  </div>
                </div>
              </motion.div>
            ) : (
              <form onSubmit={onAutoAssignRide} aria-labelledby="ride-details-title" aria-busy={bookingBusy}>
                {bookingError ? (
                  <div className={`${styles.alert} ${styles.alertError}`} role="alert">
                    {bookingError}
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
                        setBookingError(null);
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
                      onChange={(e) => setPartySize(Number(e.target.value))}
                      disabled={bookingBusy}
                    >
                      {Array.from({ length: maxSeats }, (_, idx) => idx + 1).map((n) => (
                        <option key={n} value={n}>
                          {n} seat{n === 1 ? "" : "s"}
                        </option>
                      ))}
                    </select>
                  </div>

                  {publicStops.length > 0 ? (
                    <div className={styles.field}>
                      <label className={styles.label} htmlFor="bk-pickup">
                        Pickup stop
                      </label>
                      <select
                        id="bk-pickup"
                        className={styles.select}
                        value={pickupStopId}
                        onChange={(e) => setPickupStopId(e.target.value)}
                        disabled={bookingBusy}
                      >
                        {publicStops.map((stop) => (
                          <option key={stop.id} value={stop.id}>
                            {stop.name}
                            {stop.isRank ? " (Park rank)" : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}

                  <div className={styles.field}>
                    <label className={styles.label} htmlFor="bk-location">
                      Destination / location
                    </label>
                    <select
                      id="bk-location"
                      className={styles.select}
                      value={destinationLocation}
                      onChange={(e) => setDestinationLocation(e.target.value)}
                      disabled={bookingBusy}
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
                      onChange={(e) => setTimingPreset(e.target.value as TimingPreset)}
                      disabled={bookingBusy}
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
                        disabled={bookingBusy}
                        required
                      />
                    </div>
                  ) : null}
                </div>

                {waitlistAlert ? (
                  <div className={`${styles.alert} ${styles.alertOk}`} role="status">
                    {waitlistAlert}
                  </div>
                ) : null}

                {timingPreset === "now" && selectedClass ? (
                  <p className={styles.fieldHint} role="status">
                    {selectedClass.loadingVehicles.some((vehicle) => vehicle.seatsRemaining >= clampedSeats)
                      ? `A loading ${selectedClass.label.toLowerCase()} has room for your party.`
                      : selectedClass.freeVehiclesInQueue > 0
                        ? `KeCaS will assign the next available ${selectedClass.label.toLowerCase()}.`
                        : `No ${selectedClass.label.toLowerCase()} has room for your party right now.`}
                  </p>
                ) : null}
                <div className={styles.formActions}>
                  <button
                    type="submit"
                    className={styles.btnPrimary}
                    disabled={!user || bookingBusy}
                  >
                    {timingPreset !== "now"
                      ? bookingBusy ? "Scheduling…" : "Schedule ride"
                      : bookingBusy ? "Assigning driver…"
                      : estimatedTotalKobo !== null
                        ? `Confirm ride (${formatNaira(estimatedTotalKobo)})`
                        : "Confirm ride"}
                  </button>
                  {timingPreset === "now" &&
                  selectedClass &&
                  selectedClass.freeVehiclesInQueue === 0 &&
                  !selectedClass.loadingVehicles.some((v) => v.seatsRemaining >= clampedSeats) ? (
                    <button
                      type="button"
                      className={styles.btnSecondary}
                      onClick={() =>
                        setWaitingForVehicle((cur) => (cur === vehicleCategory ? null : vehicleCategory))
                      }
                    >
                      {waitingForVehicle === vehicleCategory
                        ? `Waiting for ${selectedClass.label.toLowerCase()}… (Cancel)`
                        : `Notify me when a ${selectedClass.label.toLowerCase()} checks in`}
                    </button>
                  ) : null}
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
                      <th scope="col">Status</th>
                      <th scope="col" className={styles.num}>Vehicles</th>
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
          {scheduleMessage && tab === "mine" ? <p role="status">{scheduleMessage}</p> : null}
          {scheduledRides.length > 0 && tab === "mine" ? (
            <ul aria-label="Scheduled rides">
              {scheduledRides.map((ride) => (
                <li key={ride.id}>
                  {formatDateTime(ride.pickupUtc)} · {ride.vehicleCategory} · {ride.partySize} {ride.partySize === 1 ? "seat" : "seats"}
                  {ride.destinationLocation ? ` · ${ride.destinationLocation}` : ""}
                  {" · "}{ride.status === "EXPIRED" ? "Expired · no vehicle available"
                    : Date.parse(ride.pickupUtc) <= nowMs ? "Waiting for a vehicle" : "Scheduled"}
                  {ride.status === "EXPIRED" ? (
                    <button type="button" className={styles.btnSecondary} onClick={() => {
                      if (ride.vehicleCategory === "KEKE" || ride.vehicleCategory === "CAB" || ride.vehicleCategory === "SHUTTLE") {
                        setVehicleCategory(ride.vehicleCategory);
                      }
                      setPartySize(ride.partySize);
                      setDestinationLocation(ride.destinationLocation ?? "");
                      setAssignedRide(null);
                      setTimingPreset("now");
                      setTab("book");
                    }}>Book again</button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
          {!user ? (
            <div className={styles.empty}>Sign in to view your seat requests.</div>
          ) : loadingBookings ? (
            <TableSkeleton rows={4} cols={6} />
          ) : bookings.length === 0 ? (
            scheduledRides.length === 0 ? <div className={styles.empty}>No seat requests yet.</div> : null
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
                      (p) => p.bookingId === b.id && p.status === "SUCCESSFUL" && !p.requiresReconciliation,
                    );
                    const latePayment = payments.some((p) => p.bookingId === b.id && p.requiresReconciliation);
                    const canPay =
                      !paid && !latePayment && (b.status === "REQUESTED" || b.status === "CONFIRMED")
                      && (!b.paymentHoldExpiresAtUtc || Date.parse(b.paymentHoldExpiresAtUtc) > nowMs);

                    return (
                      <tr key={b.id}>
                        <td className={styles.mono}>{b.bookingCode}</td>
                        <td>
                          <span className={statusBadgeClass(b.status)}>{bookingStatusLabel(b.status, b.tripIsLive)}</span>
                          {paid ? (
                            <span
                              className={`${styles.badge} ${styles.badgeOk}`}
                              style={{ marginInlineStart: "0.35rem" }}
                            >
                              Paid
                            </span>
                          ) : null}
                          {latePayment ? <span className={styles.badge}>Late payment under review</span> : null}
                        </td>
                        <td className={styles.mono}>
                          {b.vehicleCode
                            ? `${b.vehicleCode}${b.vehiclePlate ? ` · ${b.vehiclePlate}` : ""}`
                            : "—"}
                          {b.driverName ? <div>{b.driverName}</div> : null}
                        </td>
                        <td className={styles.mono}>{paid ? b.rideCode ?? "—" : "—"}</td>
                        <td className={styles.num}>{b.partySize}</td>
                        <td className={styles.num}>
                          {b.farePerSeatKobo ? formatNaira(b.farePerSeatKobo * b.partySize) : "—"}
                        </td>
                        <td>
                          {b.status === "CONFIRMED" && (b.boardingDeadlineUtc || b.tripStartsAtUtc) ? (
                            <div>
                              <div>{formatCountdown(b.boardingDeadlineUtc ?? b.tripStartsAtUtc, nowMs)}</div>
                              {!paid ? (
                                <div className={styles.mono} style={{ fontSize: "0.75rem", color: "var(--muted)" }}>
                                  Seat held — pay within {formatHoldCountdown(b.createdAtUtc, nowMs)}
                                </div>
                              ) : null}
                            </div>
                          ) : (
                            formatDateTime(b.createdAtUtc)
                          )}
                        </td>
                        <td>
                          <div className={styles.btnRow}>
                            {paid && b.status === "CONFIRMED" && b.rideCode && b.tripIsLive !== false ? (
                              <button
                                type="button"
                                className={styles.btnSecondary}
                                aria-haspopup="dialog"
                                onClick={() => setRideDocument({ kind: "pass", ride: b })}
                              >
                                Boarding pass
                              </button>
                            ) : null}
                            {paid ? (
                              <button
                                type="button"
                                className={styles.btnSecondary}
                                aria-haspopup="dialog"
                                onClick={() => setRideDocument({ kind: "receipt", ride: b, payment: paid })}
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
                            {b.status === "COMPLETED" ? (
                              <>
                                {ratedBookings[b.id] ? (
                                  <span className={`${styles.badge} ${styles.badgeOk}`}>
                                    Rated {ratedBookings[b.id]}/5 ★
                                  </span>
                                ) : (
                                  <div className={styles.btnRow} role="group" aria-label="Rate ride">
                                    {[1, 2, 3, 4, 5].map((star) => (
                                      <button
                                        key={star}
                                        type="button"
                                        className={styles.btnSecondary}
                                        disabled={ratingBusyId === b.id}
                                        onClick={() => onQuickRate(b, star)}
                                        title={`Rate ${star} star${star === 1 ? "" : "s"}`}
                                      >
                                        {star}★
                                      </button>
                                    ))}
                                  </div>
                                )}
                                <button
                                  type="button"
                                  className={styles.btnSecondary}
                                  onClick={() => onRebook(b)}
                                >
                                  Book same ride again
                                </button>
                              </>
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
      </TabPanel>
      {rideDocument ? (
        <RideDocumentDialog document={rideDocument} onClose={() => setRideDocument(null)} />
      ) : null}
    </AppShell>
  );
}
