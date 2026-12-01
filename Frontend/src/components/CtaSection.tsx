"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { useAuthSession } from "@/components/useAuthSession";
import { isStaffRole } from "@/lib/auth-validation";
import type { Route } from "@/lib/schemas";
import styles from "./cta.module.css";

export function CtaSection({ routes }: { routes: Route[] | null }) {
  const router = useRouter();
  const { user, dashboardHref } = useAuthSession();
  const [routeCode, setRouteCode] = useState("");
  const [seats, setSeats] = useState(1);
  const [tearing, setTearing] = useState(false);

  useEffect(() => {
    const onSelectRoute = (event: Event) => {
      const code = (event as CustomEvent<string>).detail;
      if (typeof code === "string" && code) setRouteCode(code);
    };
    window.addEventListener("kecas:select-route", onSelectRoute);
    return () => window.removeEventListener("kecas:select-route", onSelectRoute);
  }, []);

  const firstRoute = routes === null ? null : (routes[0]?.code ?? null);
  const routeIsAvailable = routes?.some((route) => route.code === routeCode) ?? false;
  const chosen = (routeIsAvailable ? routeCode : firstRoute) || "";
  const canContinue = routes !== null && routes.length > 0 && chosen.length > 0;

  function request(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canContinue || tearing) return;

    const params = new URLSearchParams({ route: chosen, seats: String(seats) });
    const target =
      user && !isStaffRole(user.roles)
        ? `/book?${params.toString()}`
        : user && dashboardHref
          ? dashboardHref
          : `/signin?${params.toString()}`;

    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduced) {
      router.push(target);
      return;
    }

    setTearing(true);
    window.setTimeout(() => {
      router.push(target);
    }, 180);
  }

  return (
    <section className={styles.section} id="book" aria-labelledby="seat-request-title">
      <div className={styles.closing}>
        <h2 className={styles.line} id="seat-request-title">
          Board a ride now
        </h2>
        <p className={styles.after}>
          Pick your route and seats. KeCaS places you in a loading vehicle at
          the park or dispatches the next free driver in line.
        </p>
      </div>

      <form
        className={`${styles.ticket} ${tearing ? styles.ticketTearing : ""}`}
        onSubmit={request}
      >
        <div className={styles.ticketMain}>
          <div className={styles.dialogTitleRow}>
            <h3 className={styles.dialogTitle}>
              {user ? "Instant vehicle & driver assignment" : "Boarding pass continues after sign-in"}
            </h3>
            <span className={styles.ticketMark} aria-hidden="true">
              K
            </span>
          </div>
          <p className={styles.dialogNote}>
            FIFO rank dispatch · Keke (4), Cab (4), Shuttle (8).
          </p>

          <label className={styles.fieldLabel} htmlFor="route-select">
            Route
          </label>
          <select
            id="route-select"
            className={styles.select}
            value={chosen}
            onChange={(event) => setRouteCode(event.target.value)}
            disabled={!canContinue}
          >
            {!canContinue ? (
              <option value="">Routes not posted yet</option>
            ) : (
              routes.map((route) => (
                <option key={route.code} value={route.code}>
                  {route.code} — {route.name}
                </option>
              ))
            )}
          </select>

          <span className={styles.fieldLabel} id="seats-label">
            Seats
          </span>
          <div className={styles.seats} role="group" aria-labelledby="seats-label">
            {[1, 2, 3, 4].map((count) => (
              <button
                key={count}
                type="button"
                className={styles.seat}
                aria-pressed={seats === count}
                onClick={() => setSeats(count)}
              >
                {count}
              </button>
            ))}
          </div>

          <span className={`${styles.notch} ${styles.notchTop}`} aria-hidden="true" />
          <span className={`${styles.notch} ${styles.notchBottom}`} aria-hidden="true" />
        </div>

        <div className={styles.ticketStub}>
          <div className={styles.stubMeta}>
            <span className={styles.stubHeading}>BOARDING PASS</span>
            <span className={styles.stubRoute}>{chosen || "RANK"}</span>
            <span className={styles.stubSeats}>
              0{seats} {seats === 1 ? "SEAT" : "SEATS"}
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

          <button
            className={`button ${styles.primary}`}
            type="submit"
            disabled={!canContinue || tearing}
          >
            <span>
              {tearing
                ? "Opening pass…"
                : user && !isStaffRole(user.roles)
                  ? "Assign ride"
                  : user
                    ? "Open dashboard"
                    : "Sign in to board"}
            </span>
            <svg className={styles.stubArrow} viewBox="0 0 16 16" aria-hidden="true">
              <path d="M3 8h10M9 4l4 4-4 4" />
            </svg>
          </button>
        </div>
      </form>
    </section>
  );
}
