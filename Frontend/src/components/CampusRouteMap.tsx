"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { RouteSequence } from "@/components/RouteSequence";
import { getAvailability, type AvailabilityResponse } from "@/lib/app-api";
import {
  buildExplorerGraph,
  filterExplorerRoutes,
  layoutSchematicNodes,
} from "@/lib/route-explorer";
import { naira, type FareItem, type Route } from "@/lib/schemas";
import styles from "./campus-route-map.module.css";

interface Props {
  routes: Route[];
  fares: FareItem[];
}

const LINE_COLORS: Record<Route["category"], string> = {
  KEKE: "#173b2d",
  CAB: "#9b36e8",
  SHUTTLE: "#24663d",
};

export function CampusRouteMap({ routes, fares }: Props) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"ALL" | Route["category"]>("ALL");
  const [selectedRouteCode, setSelectedRouteCode] = useState<string>(routes[0]?.code ?? "");
  const [selectedStopCode, setSelectedStopCode] = useState<string>("");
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

  const activeRoute =
    visibleRoutes.find((r) => r.code === selectedRouteCode) ??
    visibleRoutes[0] ??
    graph.routes[0] ??
    null;

  const nodes = useMemo(() => layoutSchematicNodes(graph.stops, 720, 260), [graph.stops]);
  const nodeByCode = useMemo(
    () => new Map(nodes.map((n) => [n.stopCode, n])),
    [nodes],
  );

  if (routes.length === 0) {
    return null;
  }

  return (
    <section className={styles.section} id="explore" aria-labelledby="campus-map-title">
      <div className={styles.inner}>
        <div className={styles.head}>
          <div>
            <h2 id="campus-map-title" className={styles.title}>
              Interactive campus route explorer
            </h2>
            <p className={styles.sub}>
              Search any FUNAAB stop, click a station or corridor, and jump straight to booking.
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
          <input
            type="search"
            className={styles.search}
            placeholder="Search stop or route (e.g. Main Gate, SUB, COLPHYS)…"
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

        <div className={styles.grid}>
          <div className={styles.mapCard}>
            <div className={styles.svgWrap}>
              <svg
                viewBox="0 0 720 260"
                width="100%"
                height="260"
                role="img"
                aria-label="FUNAAB schematic transit map"
              >
                {visibleRoutes.map((route) => {
                  const pts = route.stops
                    .map((s) => nodeByCode.get(s.stopCode))
                    .filter((n): n is NonNullable<typeof n> => Boolean(n));
                  if (pts.length < 2) return null;
                  const isActive = activeRoute?.code === route.code;
                  const d = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ");
                  return (
                    <path
                      key={route.code}
                      d={d}
                      fill="none"
                      stroke={LINE_COLORS[route.category]}
                      strokeWidth={isActive ? 5 : 2.5}
                      strokeOpacity={isActive ? 1 : 0.32}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      style={{ cursor: "pointer" }}
                      onClick={() => setSelectedRouteCode(route.code)}
                    />
                  );
                })}

                {nodes.map((node) => {
                  const onActiveRoute =
                    activeRoute?.stops.some((s) => s.stopCode === node.stopCode) ?? false;
                  const isSelectedStop = selectedStopCode === node.stopCode;
                  return (
                    <g
                      key={node.stopCode}
                      style={{ cursor: "pointer" }}
                      onClick={() => {
                        setSelectedStopCode(node.stopCode);
                        const match = visibleRoutes.find((r) =>
                          r.stops.some((s) => s.stopCode === node.stopCode),
                        );
                        if (match) setSelectedRouteCode(match.code);
                      }}
                    >
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={isSelectedStop ? 9 : onActiveRoute ? 7 : 5}
                        fill={isSelectedStop ? "#9b36e8" : onActiveRoute ? "#173b2d" : "#f8f3e8"}
                        stroke="#173b2d"
                        strokeWidth={2}
                      />
                      <text
                        x={node.x}
                        y={node.y + 20}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight={onActiveRoute ? "600" : "400"}
                        fill="#173b2d"
                      >
                        {node.stopName.length > 16
                          ? `${node.stopName.slice(0, 15)}…`
                          : node.stopName}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className={styles.routeList} role="group" aria-label="Matching routes">
              {visibleRoutes.map((r) => (
                <button
                  key={r.code}
                  type="button"
                  className={`${styles.routeBtn} ${activeRoute?.code === r.code ? styles.routeBtnActive : ""}`}
                  onClick={() => setSelectedRouteCode(r.code)}
                >
                  {r.code} · {r.name}
                </button>
              ))}
            </div>
          </div>

          {activeRoute ? (
            <aside className={styles.detailCard} aria-label="Selected route details">
              <h3 className={styles.title} style={{ fontSize: "1.25rem" }}>
                {activeRoute.name}
              </h3>
              <div className={styles.detailMeta}>
                <span className={styles.badge}>{activeRoute.code}</span>
                <span className={styles.badge}>{activeRoute.category}</span>
                <span className={styles.badge}>{activeRoute.totalMinutes} min</span>
                <span className={styles.fareTag}>
                  {activeRoute.fareKobo !== null
                    ? naira(activeRoute.fareKobo)
                    : "Ask at rank"}
                </span>
              </div>
              <RouteSequence
                route={activeRoute}
                orientation="vertical"
                selectedStopCode={selectedStopCode || undefined}
                compact
              />
              <Link
                href={`/book?route=${encodeURIComponent(activeRoute.code)}`}
                className={styles.bookBtn}
              >
                Book seat on this route →
              </Link>
            </aside>
          ) : null}
        </div>
      </div>
    </section>
  );
}
