"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { SplitFlapText } from "@/components/SplitFlapText";
import { useAuthSession } from "@/components/useAuthSession";
import { getVehicleBoard, type VehicleBoardClassItem } from "@/lib/app-api";
import { isStaffRole } from "@/lib/auth-validation";
import { naira, type FareItem } from "@/lib/schemas";
import styles from "./hero.module.css";

type VehicleFilter = "ALL" | "KEKE" | "CAB" | "SHUTTLE";

const FILTERS: ReadonlyArray<{
  id: VehicleFilter;
  label: string;
  flap: string;
}> = [
  { id: "ALL", label: "All vehicles", flap: "LIVE FARES" },
  { id: "KEKE", label: "Keke", flap: "KEKE · 4S" },
  { id: "CAB", label: "Cab", flap: "CAB · 4S" },
  { id: "SHUTTLE", label: "Shuttle", flap: "SHUTTLE 8S" },
];

const VEHICLE_META: ReadonlyArray<{
  category: "KEKE" | "CAB" | "SHUTTLE";
  label: string;
  capacity: number;
  seatingNote: string;
}> = [
  { category: "KEKE", label: "Keke", capacity: 4, seatingNote: "4 seats" },
  { category: "CAB", label: "Cab", capacity: 4, seatingNote: "4 seats" },
  { category: "SHUTTLE", label: "Shuttle", capacity: 8, seatingNote: "8 seats (2+3+3)" },
];

export function Hero({ fares = [] }: { fares?: FareItem[] }) {
  const { user, dashboardHref } = useAuthSession();
  const [filter, setFilter] = useState<VehicleFilter>("ALL");
  const [boardItems, setBoardItems] = useState<VehicleBoardClassItem[] | null>(null);

  useEffect(() => {
    let active = true;
    const load = () => {
      getVehicleBoard().then((res) => {
        if (active && res.ok) setBoardItems(res.data);
      });
    };
    load();
    const timer = setInterval(load, 30_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const ssrFareByCategory = new Map<string, number>();
  const ssrLocFaresByCategory = new Map<string, { location: string; fareKobo: number }[]>();
  for (const fare of fares) {
    if (fare.scope === "category" && fare.category) {
      const cat = fare.category.toUpperCase();
      if (fare.locationLabel) {
        const list = ssrLocFaresByCategory.get(cat) ?? [];
        list.push({ location: fare.locationLabel, fareKobo: fare.amountKobo });
        ssrLocFaresByCategory.set(cat, list);
      } else {
        ssrFareByCategory.set(cat, fare.amountKobo);
      }
    }
  }

  const boardByCategory = new Map(boardItems?.map((item) => [item.category, item]) ?? []);
  const cards = VEHICLE_META.filter((m) => filter === "ALL" || m.category === filter).map((meta) => {
    const live = boardByCategory.get(meta.category);
    const fareKobo = live?.fareKobo ?? ssrFareByCategory.get(meta.category) ?? null;
    const locationFares = live?.locationFares ?? ssrLocFaresByCategory.get(meta.category) ?? [];
    const loadingCount = live?.loadingVehicles.length ?? 0;
    const openSeats = live?.loadingVehicles.reduce((sum, v) => sum + v.seatsRemaining, 0) ?? 0;
    const queueCount = live?.freeVehiclesInQueue ?? 0;

    return {
      ...meta,
      fareKobo,
      locationFares,
      loadingCount,
      openSeats,
      queueCount,
    };
  });

  const activeFlap = FILTERS.find((item) => item.id === filter)?.flap ?? "LIVE FARES";

  function bookHrefFor(category: "KEKE" | "CAB" | "SHUTTLE"): string {
    if (user && isStaffRole(user.roles) && dashboardHref) {
      return dashboardHref;
    }
    return user ? `/book?vehicle=${category}` : `/signin?vehicle=${category}`;
  }

  return (
    <header className={styles.header} id="top">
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
          <a href="#fares">Fares &amp; rides</a>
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
            Pick your campus ride and board in minutes
          </h1>
          <p>
            See current union-approved fares for keke, cab, and shuttle rides across
            FUNAAB, pick a live loading vehicle or schedule your departure, pay, and
            head straight to the park.
          </p>
          <div className={styles.heroActions}>
            <Link id="public-route-action" className="button" href={bookHrefFor("KEKE")}>
              Book a ride
            </Link>
            <a className={styles.secondaryAction} href="#verify">
              Check a vehicle
            </a>
          </div>

          <div className={styles.beaconStrip} role="group" aria-label="Campus vehicle classes">
            {VEHICLE_META.map((beacon) => {
              const active = filter === beacon.category;
              return (
                <button
                  key={beacon.category}
                  type="button"
                  className={`${styles.beacon} ${active ? styles.beaconActive : ""}`}
                  aria-pressed={active}
                  onClick={() =>
                    setFilter((prev) => (prev === beacon.category ? "ALL" : beacon.category))
                  }
                >
                  <span className={styles.beaconDot} aria-hidden="true" />
                  <span className={styles.beaconLabel}>{beacon.label}</span>
                  <span className={styles.beaconDetail}>{beacon.seatingNote}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className={styles.board} id="fares" aria-labelledby="vehicle-fares-title">
          <div className={styles.boardHead}>
            <div>
              <h2 id="vehicle-fares-title">Vehicle fares &amp; live bay</h2>
              <p>Flat union prices by vehicle type · updated by the union office</p>
            </div>
            <SplitFlapText
              text={activeFlap}
              columns={10}
              size="sm"
              tone="forest"
              ariaLabel={`Active vehicle filter: ${activeFlap}`}
            />
          </div>

          <div className={styles.filters} role="group" aria-label="Filter by vehicle class">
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

          <div className={styles.rows}>
            {cards.map((card) => {
              const availabilityText =
                boardItems === null
                  ? "Checking live park bay…"
                  : card.loadingCount > 0
                    ? `${card.loadingCount} loading (${card.openSeats} seat${card.openSeats === 1 ? "" : "s"} left)`
                    : card.queueCount > 0
                      ? `${card.queueCount} ready in FIFO queue`
                      : "No vehicles active yet";

              return (
                <article className={styles.routeRow} key={card.category}>
                  <div className={styles.routeRowHead}>
                    <div className={styles.routeIdentity}>
                      <span className={styles.routeCode}>{card.category}</span>
                      <div>
                        <h3 className={styles.routeName}>{card.label}</h3>
                        <span className={styles.vehicleClass}>
                          {card.seatingNote} · {availabilityText}
                        </span>
                      </div>
                    </div>
                    <div className={styles.fareBlock}>
                      {card.fareKobo !== null ? (
                        <>
                          <span className={styles.fare}>{naira(card.fareKobo)}</span>
                          <span className={styles.fareScope}>Per seat</span>
                        </>
                      ) : (
                        <span className={styles.fareMissing}>Price not set</span>
                      )}
                    </div>
                  </div>
                  <div className={styles.routeRowFoot}>
                    <span className={styles.stopCount}>
                      {card.locationFares.length > 0
                        ? `Special locations: ${card.locationFares.slice(0, 2).map((lf) => `${lf.location} ${naira(lf.fareKobo)}`).join(" · ")}`
                        : card.loadingCount > 0
                          ? "Pick a loading vehicle or join queue"
                          : "FIFO rank dispatch"}
                    </span>
                    <Link href={bookHrefFor(card.category)} className={styles.rowBook}>
                      <span>Board {card.label}</span>
                      <svg className={styles.arrowIcon} viewBox="0 0 16 16" aria-hidden="true">
                        <path d="M3 8h10M9 4l4 4-4 4" />
                      </svg>
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>

          <div className={styles.boardFoot}>
            <span>Pay online and go to the park with your QR pass</span>
            <Link href="/book" className={styles.viewAllLink}>
              Open passenger desk →
            </Link>
          </div>
        </section>
      </div>
    </header>
  );
}
