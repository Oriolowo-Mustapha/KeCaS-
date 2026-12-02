"use client";

import { BoardingScanner } from "./BoardingScanner";
import { bookingStatusLabel } from "@/lib/booking-state";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { AppShell } from "@/components/app/AppShell";
import { LiveBadge } from "@/components/app/LiveBadge";
import { useStaffSession } from "@/components/app/useStaffSession";
import { useTransitStream } from "@/components/app/useTransitStream";
import styles from "@/components/app/framed-sheet.module.css";
import driverStyles from "./driver.module.css";
import {
  checkInShift,
  checkOutShift,
  completeTrip,
  formatDateTime,
  getCheckInOptions,
  getTripManifest,
  listMyShifts,
  listMyTrips,
  startTrip,
  verifyRideCode,
  type CheckInStopOption,
  type CheckInVehicleOption,
  type ShiftItem,
  type TripItem,
  type TripManifestResponse,
  type VerifyRideCodeResponse,
} from "@/lib/app-api";

function playDriverChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(740, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(988, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
  } catch {
    // Ignore autoplay/audio errors.
  }
}

function formatAutoDepartCountdown(startsAtUtc: string, nowMs: number): string {
  const diffSec = Math.floor((new Date(startsAtUtc).getTime() - nowMs) / 1000);
  if (diffSec <= 0) return "Auto-departing now";
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `Auto-departs when full or in ${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function DriverConsolePage() {
  const { user, loading, nav } = useStaffSession({
    requiredRoles: ["DRIVER"],
  });
  const [openShift, setOpenShift] = useState<ShiftItem | null>(null);
  const [trips, setTrips] = useState<TripItem[]>([]);
  const [driverLinked, setDriverLinked] = useState(true);
  const [vehicles, setVehicles] = useState<CheckInVehicleOption[]>([]);
  const [rankStops, setRankStops] = useState<CheckInStopOption[]>([]);
  const [vehicleId, setVehicleId] = useState("");
  const [rankStopId, setRankStopId] = useState("");
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const prevSeatsRef = useRef<Map<string, number> | null>(null);

  // Manifest state
  const [manifestTripId, setManifestTripId] = useState<string | null>(null);
  const [manifest, setManifest] = useState<TripManifestResponse | null>(null);

  // Boarding pass / ride code verifier
  const [codeInput, setCodeInput] = useState("");
  const [verifyResult, setVerifyResult] = useState<VerifyRideCodeResponse | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);

  const applyCheckInOptions = useCallback(
    (data: { driverLinked: boolean; vehicles: CheckInVehicleOption[]; rankStops: CheckInStopOption[] }) => {
      setDriverLinked(data.driverLinked);
      setVehicles(data.vehicles);
      setRankStops(data.rankStops);
      setVehicleId((cur) =>
        cur && data.vehicles.some((v) => v.id === cur) ? cur : (data.vehicles[0]?.id ?? ""),
      );
      setRankStopId((cur) =>
        cur && data.rankStops.some((s) => s.id === cur) ? cur : (data.rankStops[0]?.id ?? ""),
      );
    },
    [],
  );

  const refresh = useCallback(async () => {
    if (!user) return;
    const [shiftRes, tripRes, optionsRes] = await Promise.all([
      listMyShifts(1, 5, true),
      listMyTrips(1, 20),
      getCheckInOptions(),
    ]);
    if (shiftRes.ok) {
      setOpenShift(shiftRes.data.items[0] ?? null);
    }
    if (tripRes.ok) {
      const nextTrips = tripRes.data.items;
      if (prevSeatsRef.current !== null) {
        for (const t of nextTrips) {
          const prev = prevSeatsRef.current.get(t.id) ?? 0;
          if ((t.confirmedSeats ?? 0) > prev) {
            setMsg({
              kind: "ok",
              text: `New passenger booked on ${t.tripCode} (${t.confirmedSeats} seat${t.confirmedSeats === 1 ? "" : "s"}).`,
            });
            if (soundEnabled) playDriverChime();
            break;
          }
        }
      }
      prevSeatsRef.current = new Map(nextTrips.map((t) => [t.id, t.confirmedSeats ?? 0]));
      setTrips(nextTrips);
    }
    if (optionsRes.ok) {
      applyCheckInOptions(optionsRes.data);
    }
  }, [user, applyCheckInOptions, soundEnabled]);

  const { connected } = useTransitStream(["trips", "bookings"], refresh, Boolean(user));

  useEffect(() => {
    const hasLive = trips.some((t) => t.status === "SCHEDULED" || t.status === "IN_PROGRESS");
    if (!hasLive) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [trips]);

  useEffect(() => {
    if (!user) return;
    let active = true;

    Promise.all([listMyShifts(1, 5, true), listMyTrips(1, 20), getCheckInOptions()]).then(
      ([shiftRes, tripRes, optionsRes]) => {
        if (!active) return;
        if (shiftRes.ok) setOpenShift(shiftRes.data.items[0] ?? null);
        if (tripRes.ok) {
          prevSeatsRef.current = new Map(tripRes.data.items.map((t) => [t.id, t.confirmedSeats ?? 0]));
          setTrips(tripRes.data.items);
        }
        if (optionsRes.ok) applyCheckInOptions(optionsRes.data);
      },
    );

    return () => {
      active = false;
    };
  }, [user, applyCheckInOptions]);

  const activeTrip =
    trips.find((t) => t.status === "IN_PROGRESS") ??
    trips.find((t) => t.status === "SCHEDULED") ??
    null;

  async function onCheckIn(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await checkInShift({
      vehicleId: vehicleId.trim(),
      rankStopId: rankStopId || null,
    });
    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }
    setMsg({ kind: "ok", text: "Shift started. You are checked in." });
    refresh();
  }

  async function onCheckOut() {
    if (!openShift) return;
    setMsg(null);
    const res = await checkOutShift(openShift.id);
    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }
    setMsg({ kind: "ok", text: "Shift closed. Drive safe." });
    setOpenShift(null);
    refresh();
  }

  async function onTripAction(action: "start" | "complete", tripId: string) {
    setMsg(null);
    const res = action === "start" ? await startTrip(tripId) : await completeTrip(tripId);
    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }
    setMsg({ kind: "ok", text: action === "start" ? "Trip departed." : "Trip completed." });
    refresh();
  }

  async function onToggleManifest(tripId: string) {
    if (manifestTripId === tripId) {
      setManifestTripId(null);
      setManifest(null);
      return;
    }
    setMsg(null);
    const res = await getTripManifest(tripId);
    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }
    setManifestTripId(tripId);
    setManifest(res.data);
  }

  async function onVerifyCode(e: FormEvent) {
    e.preventDefault();
    setScannerOpen(false);
    await confirmBoarding(codeInput);
  }

  async function confirmBoarding(code: string) {
    if (verifyBusy || !code.trim()) return;
    setMsg(null);
    setVerifyResult(null);
    setVerifyBusy(true);
    const res = await verifyRideCode({
      code: code.trim(),
      tripId: activeTrip?.id ?? null,
      markBoarded: true,
    });
    setVerifyBusy(false);

    if (!res.ok) {
      const text =
        res.status === 403 || res.code === "Auth.PermissionDenied"
          ? driverLinked
            ? "This boarding pass belongs to another driver's trip. You can only verify passes assigned to your own trips."
            : "Your account is not linked to a driver profile yet. Ask an operator to link it."
          : res.message;
      setMsg({ kind: "err", text });
      return;
    }

    setVerifyResult(res.data);
    setCodeInput("");
    if (manifestTripId && res.data.tripId === manifestTripId) {
      const m = await getTripManifest(manifestTripId);
      if (m.ok) setManifest(m.data);
    }
  }

  return (
    <AppShell scopeLabel="Driver console" nav={nav} user={user}>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.pageTitle}>Driver console</h1>
          <p className={styles.pageSub}>
            Manage your shift, depart or complete assigned trips, and verify passenger boarding passes.
          </p>
        </div>
        <div className={styles.btnRow}>
          <LiveBadge connected={connected} />
          <button
            type="button"
            className={styles.btnSecondary}
            onClick={() => setSoundEnabled((v) => !v)}
            aria-pressed={soundEnabled}
          >
            {soundEnabled ? "Sound: On" : "Sound: Off"}
          </button>
          <button type="button" className={styles.btnSecondary} onClick={refresh}>
            Refresh
          </button>
        </div>
      </div>

      {msg ? (
        <div
          className={`${styles.alert} ${msg.kind === "ok" ? styles.alertOk : styles.alertError}`}
          role={msg.kind === "err" ? "alert" : "status"}
        >
          {msg.text}
        </div>
      ) : null}

      {loading ? (
        <div className={styles.empty}>Loading driver console…</div>
      ) : (
        <div className={driverStyles.consoleGrid}>
          <section className={styles.card} aria-labelledby="driver-shift-title">
            <div className={styles.cardTitle}>
              <h2 id="driver-shift-title">Current shift</h2>
              <span className={styles.badge}>{openShift ? "ON SHIFT" : "OFF SHIFT"}</span>
            </div>

            {openShift ? (
              <div className={driverStyles.tripCard}>
                <p>
                  Checked in at <strong>{formatDateTime(openShift.startedAtUtc)}</strong>
                </p>
                <p className={styles.pageSub}>
                  Rank stop: <span className={styles.mono}>{openShift.rankStopCode ?? "Main rank"}</span>
                </p>
                <button
                  type="button"
                  className={`${styles.btnDanger} ${driverStyles.bigBtn}`}
                  onClick={onCheckOut}
                >
                  End shift (Check out)
                </button>
              </div>
            ) : !driverLinked ? (
              <div className={styles.alert} role="status">
                Your account is not linked to a driver profile yet. Ask an operator to link your driver record before
                checking in.
              </div>
            ) : (
              <form onSubmit={onCheckIn}>
                <div className={styles.formGrid}>
                  <div className={`${styles.field} ${styles.fieldFull}`}>
                    <label className={styles.label} htmlFor="drv-vehicle">
                      Vehicle
                    </label>
                    {vehicles.length > 0 ? (
                      <select
                        id="drv-vehicle"
                        className={styles.select}
                        value={vehicleId}
                        onChange={(e) => setVehicleId(e.target.value)}
                        required
                      >
                        {vehicles.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.code} · {v.plateNumber} ({v.category})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className={styles.alert} role="status">
                        No active vehicles are currently available to check in. Ask an operator if all vehicles are
                        already on shift.
                      </div>
                    )}
                  </div>

                  {rankStops.length > 0 ? (
                    <div className={`${styles.field} ${styles.fieldFull}`}>
                      <label className={styles.label} htmlFor="drv-rank">
                        Rank stop (optional)
                      </label>
                      <select
                        id="drv-rank"
                        className={styles.select}
                        value={rankStopId}
                        onChange={(e) => setRankStopId(e.target.value)}
                      >
                        <option value="">Any rank</option>
                        {rankStops.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.code} · {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}
                </div>

                <div className={styles.formActions}>
                  <button
                    type="submit"
                    className={`${styles.btnPrimary} ${driverStyles.bigBtn}`}
                    disabled={!driverLinked || vehicles.length === 0 || !vehicleId}
                  >
                    Start shift (Check in)
                  </button>
                </div>
              </form>
            )}
          </section>

          <section className={styles.card} aria-labelledby="driver-verify-title">
            <div className={styles.cardTitle}>
              <h2 id="driver-verify-title">Board passenger (QR / Ride code)</h2>
            </div>
            <p className={styles.pageSub}>
              Enter the passenger&apos;s ride code or scan their QR boarding pass to verify and mark them boarded.
            </p>
            <div className={styles.formActions}>
              <button
                type="button"
                className={styles.btnSecondary}
                aria-expanded={scannerOpen}
                aria-controls="boarding-qr-scanner"
                disabled={verifyBusy}
                onClick={() => setScannerOpen((open) => !open)}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
                  <path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M7 7h4v4H7zm6 6h4v4h-4z" />
                </svg>
                {scannerOpen ? "Close camera" : "Scan QR code"}
              </button>
            </div>
            <div id="boarding-qr-scanner">
              {scannerOpen ? <BoardingScanner onScan={(code) => {
                setScannerOpen(false);
                void confirmBoarding(code);
              }} /> : null}
            </div>
            <form onSubmit={onVerifyCode} style={{ marginTop: "1rem" }}>
              <div className={styles.field}>
                <label className={styles.label} htmlFor="drv-code">
                  Ride code or QR payload
                </label>
                <input
                  id="drv-code"
                  className={`${styles.input} ${styles.mono}`}
                  placeholder="RIDE-8812 or KECAS|BKG-...|RIDE-..."
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  required
                />
              </div>
              <div className={styles.formActions}>
                <button
                  type="submit"
                  className={`${styles.btnPrimary} ${driverStyles.bigBtn}`}
                  disabled={verifyBusy}
                >
                  {verifyBusy ? "Checking…" : "Verify & Board"}
                </button>
              </div>
            </form>

            {verifyResult ? (
              <div
                className={`${styles.alert} ${verifyResult.valid ? styles.alertOk : styles.alertError}`}
                role="status"
                style={{ marginTop: "1rem" }}
              >
                <div>
                  <strong>{verifyResult.valid ? "Pass verified" : "Pass not valid"}</strong> —{" "}
                  {verifyResult.passengerName} ({verifyResult.partySize} seat
                  {verifyResult.partySize === 1 ? "" : "s"})
                </div>
                <div className={styles.mono} style={{ marginTop: "0.25rem", fontSize: "0.8125rem" }}>
                  {verifyResult.bookingCode} · {verifyResult.rideCode ?? "—"} · {bookingStatusLabel(verifyResult.status, verifyResult.tripIsLive ?? verifyResult.boardedNow)}
                  {verifyResult.boardedNow ? " · Boarded now" : ""}
                </div>
              </div>
            ) : null}
          </section>

          <section className={styles.card} style={{ gridColumn: "1 / -1" }} aria-labelledby="driver-trips-title">
            <div className={styles.cardTitle}>
              <h2 id="driver-trips-title">My assigned trips ({trips.length})</h2>
            </div>

            {trips.length === 0 ? (
              <div className={styles.empty}>No trips assigned to you yet.</div>
            ) : (
              <div style={{ display: "grid", gap: "0.875rem" }}>
                {trips.map((t) => {
                  const isActive = t.status === "IN_PROGRESS" || t.status === "SCHEDULED";
                  return (
                    <div
                      key={t.id}
                      className={`${driverStyles.tripCard} ${t.status === "IN_PROGRESS" ? driverStyles.tripCardActive : ""}`}
                    >
                      <div className={driverStyles.tripHeader}>
                        <div>
                          <span className={styles.mono} style={{ fontWeight: 600 }}>
                            {t.tripCode}
                          </span>{" "}
                          · <strong>{t.routeCode}</strong>
                          {t.vehicleCode ? ` · ${t.vehicleCode}` : ""}
                        </div>
                        <span className={styles.badge}>{t.status}</span>
                      </div>

                      <div className={styles.pageSub} style={{ margin: 0 }}>
                        {formatDateTime(t.startsAtUtc)} → {formatDateTime(t.endsAtUtc)}
                      </div>
                      {t.status === "SCHEDULED" ? (
                        <div className={styles.mono} style={{ fontSize: "0.75rem", color: "var(--color-forest)" }}>
                          {formatAutoDepartCountdown(t.startsAtUtc, nowMs)}
                        </div>
                      ) : t.status === "IN_PROGRESS" ? (
                        <div className={styles.mono} style={{ fontSize: "0.75rem", color: "var(--color-forest)" }}>
                          In progress · Auto-completes at {formatDateTime(t.endsAtUtc)}
                        </div>
                      ) : null}

                      <div className={styles.btnRow}>
                        {t.status === "SCHEDULED" ? (
                          <button
                            type="button"
                            className={styles.btnSecondary}
                            onClick={() => onTripAction("start", t.id)}
                          >
                            Depart now
                          </button>
                        ) : null}
                        {t.status === "IN_PROGRESS" ? (
                          <button
                            type="button"
                            className={styles.btnSecondary}
                            onClick={() => onTripAction("complete", t.id)}
                          >
                            Complete trip
                          </button>
                        ) : null}
                        {isActive || t.status === "COMPLETED" ? (
                          <button
                            type="button"
                            className={styles.btnSecondary}
                            onClick={() => onToggleManifest(t.id)}
                          >
                            {manifestTripId === t.id ? "Hide manifest" : "Passenger manifest"}
                          </button>
                        ) : null}
                      </div>

                      {manifestTripId === t.id && manifest ? (
                        <div className={driverStyles.manifestList} role="region" aria-label="Trip passenger manifest">
                          <div style={{ fontWeight: 600, fontSize: "0.875rem" }}>
                            Confirmed seats: {manifest.confirmedSeats} · Bookings: {manifest.items.length}
                          </div>
                          {manifest.items.length === 0 ? (
                            <p className={styles.pageSub} style={{ margin: 0 }}>
                              No passenger bookings on this trip yet.
                            </p>
                          ) : (
                            manifest.items.map((item) => (
                              <div key={item.bookingId} className={driverStyles.manifestRow}>
                                <div>
                                  <strong>{item.passengerName}</strong> ({item.partySize} seat
                                  {item.partySize === 1 ? "" : "s"})
                                  <div className={styles.mono} style={{ fontSize: "0.75rem" }}>
                                    {item.bookingCode} · Ride: {item.rideCode ?? "—"}
                                  </div>
                                  {item.pickupStopName || item.dropoffStopName ? (
                                    <div className={styles.pageSub} style={{ margin: 0, fontSize: "0.75rem" }}>
                                      {item.pickupStopName ?? "Main Park"} → {item.dropoffStopName ?? "Campus stop"}
                                    </div>
                                  ) : null}
                                </div>
                                <span className={styles.badge}>{bookingStatusLabel(item.status, isActive)}</span>
                              </div>
                            ))
                          )}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}
