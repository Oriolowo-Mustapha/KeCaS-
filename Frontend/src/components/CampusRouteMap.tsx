"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { RouteSequence } from "@/components/RouteSequence";
import { getAvailability, type AvailabilityResponse } from "@/lib/app-api";
import {
  FUNAAB_CORE_BOUNDS,
  FUNAAB_FULL_BOUNDS,
  FUNAAB_ROADS,
  FUNAAB_STOPS,
  buildGoogleMapsDirectionsUrl,
  findShortestCampusRoute,
  projectGeoToSvg,
  type VehicleClass,
} from "@/lib/funaab-router";
import { buildExplorerGraph, filterExplorerRoutes } from "@/lib/route-explorer";
import { naira, type FareItem, type Route } from "@/lib/schemas";
import styles from "./campus-route-map.module.css";

interface Props {
  routes: Route[];
  fares: FareItem[];
}

const LINE_COLORS: Record<VehicleClass, string> = {
  KEKE: "#173b2d",
  CAB: "#9b36e8",
  SHUTTLE: "#24663d",
};

export function CampusRouteMap({ routes, fares }: Props) {
  const [mode, setMode] = useState<"planner" | "posted">("planner");
  const [fromCode, setFromCode] = useState("CAMP");
  const [toCode, setToCode] = useState("SEN");
  const [plannerClass, setPlannerClass] = useState<VehicleClass>("KEKE");
  const [mapScope, setMapScope] = useState<"full" | "core">("full");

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
    graph.routes[0] ??
    null;

  const plan = useMemo(
    () => findShortestCampusRoute(fromCode, toCode, plannerClass),
    [fromCode, toCode, plannerClass],
  );

  const matchingPostedRoutes = useMemo(() => {
    if (!plan) return [];
    return graph.routes.filter(
      (r) =>
        r.stops.some((s) => s.stopCode === plan.fromCode) &&
        r.stops.some((s) => s.stopCode === plan.toCode),
    );
  }, [graph.routes, plan]);

  const bounds = mapScope === "core" ? FUNAAB_CORE_BOUNDS : FUNAAB_FULL_BOUNDS;
  const visibleStops = useMemo(
    () =>
      FUNAAB_STOPS.filter(
        (s) =>
          s.lat >= bounds.minLat - 0.001 &&
          s.lat <= bounds.maxLat + 0.001 &&
          s.lng >= bounds.minLng - 0.001 &&
          s.lng <= bounds.maxLng + 0.001,
      ),
    [bounds],
  );

  const posMap = useMemo(() => {
    const m = new Map<string, { x: number; y: number }>();
    for (const s of FUNAAB_STOPS) {
      m.set(s.code, projectGeoToSvg(s.lat, s.lng, bounds, 760, 420, 42));
    }
    return m;
  }, [bounds]);

  const highlightedEdges = useMemo(() => {
    const set = new Set<string>();
    const seq =
      mode === "planner"
        ? (plan?.stops.map((s) => s.stopCode) ?? [])
        : (activePostedRoute?.stops.map((s) => s.stopCode) ?? []);
    for (let i = 1; i < seq.length; i++) {
      set.add(`${seq[i - 1]}->${seq[i]}`);
      set.add(`${seq[i]}->${seq[i - 1]}`);
    }
    return set;
  }, [mode, plan, activePostedRoute]);

  const highlightedStops = useMemo(() => {
    const seq =
      mode === "planner"
        ? (plan?.stops.map((s) => s.stopCode) ?? [])
        : (activePostedRoute?.stops.map((s) => s.stopCode) ?? []);
    return new Set(seq);
  }, [mode, plan, activePostedRoute]);

  const gmapsUrl = buildGoogleMapsDirectionsUrl(fromCode, toCode);
  const recommendedRoute = matchingPostedRoutes[0] ?? activePostedRoute;

  return (
    <section className={styles.section} id="explore" aria-labelledby="campus-map-title">
      <div className={styles.inner}>
        <div className={styles.head}>
          <div>
            <h2 id="campus-map-title" className={styles.title}>
              FUNAAB campus road map &amp; route finder
            </h2>
            <p className={styles.sub}>
              Mapped along Alabata Road, Ceremonial Road, Colamrud Path, and Fadama Road across 20 FUNAAB stops.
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

          <div className={styles.chips} role="group" aria-label="Map zoom">
            <button
              type="button"
              className={`${styles.chip} ${mapScope === "full" ? styles.chipActive : ""}`}
              onClick={() => setMapScope("full")}
            >
              Camp → Campus (Full)
            </button>
            <button
              type="button"
              className={`${styles.chip} ${mapScope === "core" ? styles.chipActive : ""}`}
              onClick={() => setMapScope("core")}
            >
              Main Campus Core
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
              {FUNAAB_STOPS.map((s) => (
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
              {FUNAAB_STOPS.map((s) => (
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
            <div className={styles.svgWrap}>
              <svg
                viewBox="0 0 760 420"
                width="100%"
                height="420"
                role="img"
                aria-label="Geographic road map of FUNAAB campus"
              >
                <rect width="760" height="420" rx="8" fill="#f3ecd9" />

                {/* Road segments */}
                {FUNAAB_ROADS.map((road) => {
                  const p1 = posMap.get(road.from);
                  const p2 = posMap.get(road.to);
                  if (!p1 || !p2) return null;
                  const fromStop = FUNAAB_STOPS.find((s) => s.code === road.from);
                  const toStop = FUNAAB_STOPS.find((s) => s.code === road.to);
                  if (
                    mapScope === "core" &&
                    (!visibleStops.some((s) => s.code === fromStop?.code) ||
                      !visibleStops.some((s) => s.code === toStop?.code))
                  ) {
                    return null;
                  }
                  const active = highlightedEdges.has(`${road.from}->${road.to}`);
                  return (
                    <line
                      key={`${road.from}-${road.to}`}
                      x1={p1.x}
                      y1={p1.y}
                      x2={p2.x}
                      y2={p2.y}
                      stroke={
                        active
                          ? LINE_COLORS[mode === "planner" ? plannerClass : (activePostedRoute?.category ?? "KEKE")]
                          : "#c2b89f"
                      }
                      strokeWidth={active ? 5.5 : 2.5}
                      strokeLinecap="round"
                    />
                  );
                })}

                {/* Station pins */}
                {visibleStops.map((stop) => {
                  const pos = posMap.get(stop.code);
                  if (!pos) return null;
                  const onPath = highlightedStops.has(stop.code);
                  const isOrigin = mode === "planner" && stop.code === fromCode;
                  const isDest = mode === "planner" && stop.code === toCode;
                  return (
                    <g
                      key={stop.code}
                      style={{ cursor: "pointer" }}
                      onClick={() => {
                        if (mode === "planner") {
                          if (stop.code === fromCode) return;
                          setToCode(stop.code);
                        } else {
                          const match = visibleRoutes.find((r) =>
                            r.stops.some((s) => s.stopCode === stop.code),
                          );
                          if (match) setSelectedRouteCode(match.code);
                        }
                      }}
                    >
                      <circle
                        cx={pos.x}
                        cy={pos.y}
                        r={isOrigin || isDest ? 8.5 : onPath ? 6.5 : 4.5}
                        fill={
                          isOrigin
                            ? "#24663d"
                            : isDest
                              ? "#9b36e8"
                              : onPath
                                ? "#173b2d"
                                : "#fffdf7"
                        }
                        stroke="#173b2d"
                        strokeWidth={2}
                      />
                      <text
                        x={pos.x}
                        y={pos.y - 10}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight={onPath ? "700" : "500"}
                        fill="#173b2d"
                      >
                        {stop.shortLabel}
                      </text>
                    </g>
                  );
                })}
              </svg>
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
            {mode === "planner" && plan ? (
              <>
                <h3 className={styles.title} style={{ fontSize: "1.25rem" }}>
                  {plan.fromCode} → {plan.toCode}
                </h3>
                <div className={styles.detailMeta}>
                  <span className={styles.badge}>{plan.category}</span>
                  <span className={styles.badge}>
                    {(plan.totalDistanceMeters / 1000).toFixed(2)} km
                  </span>
                  <span className={styles.badge}>{plan.totalMinutes} min est.</span>
                </div>
                <p className={styles.sub} style={{ marginBottom: "0.75rem" }}>
                  <strong>Roads:</strong> {plan.roadNames.join(" → ") || "Same stop"}
                </p>

                <RouteSequence
                  route={{
                    code: `${plan.fromCode}-${plan.toCode}`,
                    name: "Road Path",
                    stops: plan.stops.map((s) => ({
                      stopCode: s.stopCode,
                      stopName: s.stopName,
                      seq: s.seq,
                      minsFromStart: s.minsFromStart,
                    })),
                  }}
                  orientation="vertical"
                  compact
                />

                {matchingPostedRoutes.length > 0 ? (
                  <div style={{ marginTop: "0.875rem", fontSize: "0.875rem" }}>
                    <strong>Matching KeCaS routes:</strong>
                    <div className={styles.routeList}>
                      {matchingPostedRoutes.map((r) => (
                        <Link
                          key={r.code}
                          href={`/book?route=${encodeURIComponent(r.code)}`}
                          className={styles.routeBtn}
                        >
                          {r.code} ({r.fareKobo !== null ? naira(r.fareKobo) : "Ask rank"})
                        </Link>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginTop: "1rem" }}>
                  <Link
                    href={
                      recommendedRoute
                        ? `/book?route=${encodeURIComponent(recommendedRoute.code)}`
                        : "/book"
                    }
                    className={styles.bookBtn}
                    style={{ marginTop: 0 }}
                  >
                    Book seat →
                  </Link>
                  {gmapsUrl ? (
                    <a
                      href={gmapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className={styles.routeBtn}
                      style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}
                    >
                      Open in Google Maps ↗
                    </a>
                  ) : null}
                </div>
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
                <Link
                  href={`/book?route=${encodeURIComponent(activePostedRoute.code)}`}
                  className={styles.bookBtn}
                >
                  Book seat on this route →
                </Link>
              </>
            ) : (
              <p className={styles.sub}>Select any two FUNAAB stops to compute the road route.</p>
            )}
          </aside>
        </div>
      </div>
    </section>
  );
}
