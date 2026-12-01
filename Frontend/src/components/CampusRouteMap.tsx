"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { RouteSequence } from "@/components/RouteSequence";
import { getAvailability, type AvailabilityResponse } from "@/lib/app-api";
import type { VehicleClass } from "@/lib/funaab-router";
import { CAMPUS_LANDMARKS, campusLandmark, traceCampusLeg } from "@/lib/funaab-campus-map";
import { buildExplorerGraph, filterExplorerRoutes } from "@/lib/route-explorer";
import { naira, type FareItem, type Route } from "@/lib/schemas";
import styles from "./campus-route-map.module.css";

const FunaabLeafletMap = dynamic(
  () => import("./FunaabLeafletMap").then((m) => m.FunaabLeafletMap),
  {
    ssr: false,
    loading: () => (
      <div className={styles.mapLoading}>Loading interactive campus map…</div>
    ),
  },
);

interface Props {
  routes: Route[];
  fares: FareItem[];
}

export function CampusRouteMap({ routes, fares }: Props) {
  const [mode, setMode] = useState<"planner" | "posted">("planner");
  const [fromCode, setFromCode] = useState("GATE");
  const [toCode, setToCode] = useState("SEN");
  const [plannerClass, setPlannerClass] = useState<VehicleClass>("KEKE");

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"ALL" | VehicleClass>("ALL");
  const [selectedRouteCode, setSelectedRouteCode] = useState<string>(routes[0]?.code ?? "");
  const [availability, setAvailability] = useState<AvailabilityResponse | null>(null);

  useEffect(() => {
    let active = true;
    getAvailability().then((res) => {
      if (active && res.ok) setAvailability(res.data);
    });
    return () => {
      active = false;
    };
  }, []);

  const graph = useMemo(() => buildExplorerGraph(routes, fares), [routes, fares]);
  const visibleRoutes = useMemo(
    () => filterExplorerRoutes(graph.routes, query, category),
    [graph.routes, query, category],
  );

  const activePostedRoute =
    visibleRoutes.find((r) => r.code === selectedRouteCode) ??
    visibleRoutes[0] ??
    null;

  const origin = campusLandmark(fromCode);
  const destination = campusLandmark(toCode);
  const hasPath = origin && destination && traceCampusLeg(fromCode, toCode).length > 0;

  const matchingPostedRoutes = useMemo(() => {
    return graph.routes.filter((route) => {
      if (route.category !== plannerClass) return false;
      const codes = route.stops.map((stop) => campusLandmark(stop.stopCode)?.code);
      const start = codes.indexOf(fromCode);
      return start >= 0 && codes.indexOf(toCode, start + 1) > start;
    });
  }, [graph.routes, fromCode, toCode, plannerClass]);

  const activeStops = useMemo(
    () =>
      mode === "planner"
        ? (fromCode === toCode ? [fromCode] : [fromCode, toCode])
        : (activePostedRoute?.stops.map((s) => s.stopCode) ?? []),
    [mode, fromCode, toCode, activePostedRoute],
  );

  const handleSelectStop = (stopCode: string, role: "from" | "to") => {
    setMode("planner");
    if (role === "from") {
      setFromCode(stopCode);
    } else {
      setToCode(stopCode);
    }
  };

  return (
    <section className={styles.section} id="explore" aria-labelledby="campus-map-title">
      <div className={styles.inner}>
        <div className={styles.head}>
          <div>
            <h2 id="campus-map-title" className={styles.title}>
              FUNAAB campus road map &amp; route finder
            </h2>
            <p className={styles.sub}>
              Choose two landmarks to trace a route on the illustrated campus map.
            </p>
          </div>
          {availability && availability.items.length > 0 ? (
            <div className={styles.liveStrip} aria-label="Vehicles currently on shift">
              {availability.items.map((item) => (
                <span key={item.value} className={styles.livePill}>
                  <span>{item.value}</span>
                  <strong>{item.count} on shift</strong>
                </span>
              ))}
            </div>
          ) : null}
        </div>

        <div className={styles.controls}>
          <div className={styles.chips} role="tablist" aria-label="Explorer mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "planner"}
              className={`${styles.chip} ${mode === "planner" ? styles.chipActive : ""}`}
              onClick={() => setMode("planner")}
            >
              Plan a FUNAAB trip
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "posted"}
              className={`${styles.chip} ${mode === "posted" ? styles.chipActive : ""}`}
              onClick={() => setMode("posted")}
            >
              Posted KeCaS routes ({graph.routes.length})
            </button>
          </div>

        </div>

        {mode === "planner" ? (
          <div className={styles.controls}>
            <select
              className={styles.search}
              value={fromCode}
              onChange={(e) => setFromCode(e.target.value)}
              aria-label="Origin FUNAAB stop"
            >
              {CAMPUS_LANDMARKS.map((s) => (
                <option key={s.code} value={s.code}>
                  From: {s.name} ({s.code})
                </option>
              ))}
            </select>
            <select
              className={styles.search}
              value={toCode}
              onChange={(e) => setToCode(e.target.value)}
              aria-label="Destination FUNAAB stop"
            >
              {CAMPUS_LANDMARKS.map((s) => (
                <option key={s.code} value={s.code}>
                  To: {s.name} ({s.code})
                </option>
              ))}
            </select>
            <div className={styles.chips} role="group" aria-label="Vehicle class">
              {(["KEKE", "CAB", "SHUTTLE"] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`${styles.chip} ${plannerClass === cat ? styles.chipActive : ""}`}
                  onClick={() => setPlannerClass(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className={styles.controls}>
            <input
              type="search"
              className={styles.search}
              placeholder="Search stop or route (e.g. Camp, Senate, COLENG, Hostels)…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search campus stops and routes"
            />
            <div className={styles.chips} role="group" aria-label="Filter explorer by vehicle class">
              {(["ALL", "KEKE", "CAB", "SHUTTLE"] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`${styles.chip} ${category === cat ? styles.chipActive : ""}`}
                  onClick={() => setCategory(cat)}
                >
                  {cat === "ALL" ? "All classes" : cat}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className={styles.grid}>
          <div className={styles.mapCard}>
            <div className={styles.mapViewport}>
              <FunaabLeafletMap
                activeStops={activeStops}
                onSelectStop={handleSelectStop}
              />
            </div>

            <div className={styles.mapLegend} aria-label="Map legend">
              <span className={styles.legendItem}>
                <span className={styles.legendDot} style={{ background: "#14532d" }} />
                Origin
              </span>
              <span className={styles.legendItem}>
                <span className={styles.legendDot} style={{ background: "#7c28a4" }} />
                Destination
              </span>
              <span className={styles.legendItem}>
                <span className={styles.legendDot} style={{ background: "#7c28a4" }} />
                Active route
              </span>
              <span className={styles.legendItem}>
                <span className={styles.legendDot} style={{ background: "#475569" }} />
                Campus stop (click to set)
              </span>
            </div>

            {mode === "posted" && visibleRoutes.length > 0 ? (
              <div className={styles.routeList} role="group" aria-label="Matching posted routes">
                {visibleRoutes.map((r) => (
                  <button
                    key={r.code}
                    type="button"
                    className={`${styles.routeBtn} ${activePostedRoute?.code === r.code ? styles.routeBtnActive : ""}`}
                    onClick={() => setSelectedRouteCode(r.code)}
                  >
                    {r.code} · {r.name}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <aside className={styles.detailCard} aria-label="Route plan and details">
            {mode === "planner" ? (
              <>
                <h3 className={styles.title} style={{ fontSize: "1.25rem" }}>
                  {origin?.name} → {destination?.name}
                </h3>
                <p className={styles.sub}>
                  {fromCode === toCode
                    ? "Choose a different destination."
                    : hasPath
                      ? "The highlighted line follows the roads shown on the campus map. The pins mark the landmarks."
                      : "This map does not show a connecting road."}
                </p>
                {matchingPostedRoutes.length > 0 ? (
                  <div className={styles.routeList} aria-label="Matching routes to book">
                    {matchingPostedRoutes.map((route) => (
                      <Link
                        key={route.code}
                        href={`/book?route=${encodeURIComponent(route.code)}`}
                        className={styles.routeBtn}
                      >
                        {route.code} · {route.fareKobo !== null ? naira(route.fareKobo) : "Ask at rank"}
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className={styles.sub}>No posted {plannerClass.toLowerCase()} route serves both stops in this order.</p>
                )}
              </>
            ) : activePostedRoute ? (
              <>
                <h3 className={styles.title} style={{ fontSize: "1.25rem" }}>
                  {activePostedRoute.name}
                </h3>
                <div className={styles.detailMeta}>
                  <span className={styles.badge}>{activePostedRoute.code}</span>
                  <span className={styles.badge}>{activePostedRoute.category}</span>
                  <span className={styles.badge}>{activePostedRoute.totalMinutes} min</span>
                  <span className={styles.fareTag}>
                    {activePostedRoute.fareKobo !== null
                      ? naira(activePostedRoute.fareKobo)
                      : "Ask at rank"}
                  </span>
                </div>
                <RouteSequence route={activePostedRoute} orientation="vertical" compact />
                {activeStops.some((code) => !campusLandmark(code)) ? (
                  <p className={styles.sub}>This route includes stops beyond the illustrated map or without a confirmed landmark.</p>
                ) : null}
                <Link
                  href={`/book?route=${encodeURIComponent(activePostedRoute.code)}`}
                  className={styles.bookBtn}
                >
                  Book seat on this route →
                </Link>
              </>
            ) : (
              <p className={styles.sub}>No posted routes found.</p>
            )}
          </aside>
        </div>
      </div>
    </section>
  );
}
