"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { useAuthSession } from "@/components/useAuthSession";
import { isStaffRole } from "@/lib/auth-validation";
import { naira, type FareItem } from "@/lib/schemas";
import styles from "./cta.module.css";

type VehicleChoice = "KEKE" | "CAB" | "SHUTTLE";
type TimingChoice = "now" | "15" | "30" | "60";

const VEHICLES: ReadonlyArray<{ id: VehicleChoice; label: string; capacity: number }> = [
  { id: "KEKE", label: "Keke (4 seats)", capacity: 4 },
  { id: "CAB", label: "Cab (4 seats)", capacity: 4 },
  { id: "SHUTTLE", label: "Shuttle (8 seats · 2+3+3)", capacity: 8 },
];

const TIMINGS: ReadonlyArray<{ id: TimingChoice; label: string }> = [
  { id: "now", label: "Board now" },
  { id: "15", label: "+15 min" },
  { id: "30", label: "+30 min" },
  { id: "60", label: "+1 hr" },
];

export function CtaSection({ fares = [] }: { fares?: FareItem[] }) {
  const router = useRouter();
  const { user, dashboardHref } = useAuthSession();
  const [vehicle, setVehicle] = useState<VehicleChoice>("KEKE");
  const [seats, setSeats] = useState(1);
  const [when, setWhen] = useState<TimingChoice>("now");
  const [navigating, startNavigation] = useTransition();

  const maxSeats = vehicle === "SHUTTLE" ? 8 : 4;
  const clampedSeats = Math.min(seats, maxSeats);
  const unitFare = fares.find(
    (f) => f.scope === "category" && f.category?.toUpperCase() === vehicle,
  )?.amountKobo;
  const totalEstimate = unitFare ? unitFare * clampedSeats : null;

  function request(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (navigating) return;

    const params = new URLSearchParams({
      vehicle,
      seats: String(clampedSeats),
      when,
    });
    const target =
      user && !isStaffRole(user.roles)
        ? `/book?${params.toString()}`
        : user && dashboardHref
          ? dashboardHref
          : `/signin?${params.toString()}`;

    startNavigation(() => {
      router.push(target);
    });
  }

  return (
    <section className={styles.section} id="book" aria-labelledby="seat-request-title">
      <div className={styles.closing}>
        <h2 className={styles.line} id="seat-request-title">
          Board a ride now
        </h2>
        <p className={styles.after}>
          Pick your vehicle type and departure time. Choose a live loading vehicle
          at the park or join the next driver in line, pay, and head to the park.
        </p>
      </div>

      <form
        className={`${styles.ticket} ${navigating ? styles.ticketTearing : ""}`}
        onSubmit={request}
      >
        <div className={styles.ticketMain}>
          <div className={styles.dialogTitleRow}>
            <h3 className={styles.dialogTitle}>
              {user ? "Instant vehicle & timing pass" : "Boarding pass continues after sign-in"}
            </h3>
            <span className={styles.ticketMark} aria-hidden="true">
              K
            </span>
          </div>
          <p className={styles.dialogNote}>
            Keke (4) · Cab (4) · Shuttle (8) · Live loading &amp; scheduled rides.
          </p>

          <label className={styles.fieldLabel} htmlFor="vehicle-select">
            Vehicle type
          </label>
          <select
            id="vehicle-select"
            className={styles.select}
            value={vehicle}
            onChange={(event) => {
              const next = event.target.value as VehicleChoice;
              setVehicle(next);
              if (next !== "SHUTTLE" && seats > 4) setSeats(4);
            }}
          >
            {VEHICLES.map((v) => {
              const price = fares.find(
                (f) => f.scope === "category" && f.category?.toUpperCase() === v.id,
              )?.amountKobo;
              return (
                <option key={v.id} value={v.id}>
                  {v.label} {price ? `· ${naira(price)}/seat` : ""}
                </option>
              );
            })}
          </select>

          <span className={styles.fieldLabel} id="seats-label">
            Seats
          </span>
          <div className={styles.seats} role="group" aria-labelledby="seats-label">
            {Array.from({ length: maxSeats }, (_, idx) => idx + 1).map((count) => (
              <button
                key={count}
                type="button"
                className={styles.seat}
                aria-pressed={clampedSeats === count}
                onClick={() => setSeats(count)}
              >
                {count}
              </button>
            ))}
          </div>

          <span className={styles.fieldLabel} id="timing-label" style={{ marginTop: "0.75rem" }}>
            When
          </span>
          <div className={styles.seats} role="group" aria-labelledby="timing-label">
            {TIMINGS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={styles.seat}
                style={{ width: "auto", paddingInline: "0.65rem" }}
                aria-pressed={when === t.id}
                onClick={() => setWhen(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          <span className={`${styles.notch} ${styles.notchTop}`} aria-hidden="true" />
          <span className={`${styles.notch} ${styles.notchBottom}`} aria-hidden="true" />
        </div>

        <div className={styles.ticketStub}>
          <div className={styles.stubMeta}>
            <span className={styles.stubHeading}>BOARDING PASS</span>
            <span className={styles.stubRoute}>{vehicle}</span>
            <span className={styles.stubSeats}>
              0{clampedSeats} {clampedSeats === 1 ? "SEAT" : "SEATS"}
              {totalEstimate ? ` · ${naira(totalEstimate)}` : ""}
            </span>
          </div>

          <svg className={styles.barcode} viewBox="0 0 88 24" aria-hidden="true">
            <rect x="0" y="0" width="4" height="24" />
            <rect x="7" y="0" width="2" height="24" />
            <rect x="13" y="0" width="6" height="24" />
            <rect x="23" y="0" width="2" height="24" />
            <rect x="29" y="0" width="5" height="24" />
            <rect x="38" y="0" width="3" height="24" />
            <rect x="45" y="0" width="7" height="24" />
            <rect x="56" y="0" width="2" height="24" />
            <rect x="62" y="0" width="5" height="24" />
            <rect x="71" y="0" width="3" height="24" />
            <rect x="78" y="0" width="6" height="24" />
          </svg>

          <button type="submit" className={styles.submit}>
            {navigating ? "Opening desk..." : user ? "Choose vehicle" : "Continue"}
          </button>
        </div>
      </form>
    </section>
  );
}
