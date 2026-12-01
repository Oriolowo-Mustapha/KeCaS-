"use client";

import { useEffect, useMemo, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { CAMPUS_IMAGE, CAMPUS_LANDMARKS, campusLandmark, traceCampusStops, type MapPoint } from "@/lib/funaab-campus-map";
import styles from "./campus-route-map.module.css";

interface Props {
  activeStops: readonly string[];
  onSelectStop: (code: string, role: "from" | "to") => void;
}

const imageBounds = L.latLngBounds([[-CAMPUS_IMAGE.height, 0], [0, CAMPUS_IMAGE.width]]);
const toLatLng = ([x, y]: MapPoint): L.LatLngTuple => [-y, x];
const allowsMapMotion = () => window.matchMedia("(prefers-reduced-motion: no-preference)").matches;

export function FunaabLeafletMap({ activeStops, onSelectStop }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const routesRef = useRef<L.LayerGroup | null>(null);
  const markersRef = useRef(new Map<string, HTMLElement>());
  const selectRef = useRef(onSelectStop);
  const routeLegs = useMemo(() => traceCampusStops(activeStops), [activeStops]);

  useEffect(() => {
    selectRef.current = onSelectStop;
  }, [onSelectStop]);

  useEffect(() => {
    if (!container.current) return;

    const animate = allowsMapMotion();
    const map = L.map(container.current, {
      crs: L.CRS.Simple,
      minZoom: -4,
      maxZoom: 2,
      zoomSnap: 0.25,
      scrollWheelZoom: false,
      zoomAnimation: animate,
      fadeAnimation: animate,
      inertia: animate,
    });
    mapRef.current = map;
    L.imageOverlay(CAMPUS_IMAGE.url, imageBounds, { alt: "KeCaS Campus Atlas of FUNAAB" }).addTo(map);
    routesRef.current = L.layerGroup().addTo(map);
    map.fitBounds(imageBounds);

    for (const landmark of CAMPUS_LANDMARKS) {
      const popup = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = landmark.name;
      popup.append(title);
      for (const [role, label] of [["from", "Start here"], ["to", "End here"]] as const) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = label;
        button.className = styles.mapPopupAction;
        button.addEventListener("click", () => {
          selectRef.current(landmark.code, role);
          map.closePopup();
        });
        popup.append(button);
      }
      const marker = L.marker(toLatLng(landmark.pin), {
        icon: L.divIcon({ className: styles.mapPin, iconSize: [28, 28], iconAnchor: [14, 14] }),
      }).bindPopup(popup).bindTooltip(landmark.name, { direction: "top" }).addTo(map);
      const markerElement = marker.getElement();
      if (markerElement) {
        markerElement.setAttribute("aria-label", landmark.name);
        markersRef.current.set(landmark.code, markerElement);
      }
      marker.on("popupopen", () => popup.querySelector("button")?.focus({ preventScroll: true }));
    }

    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container.current);
    const markers = markersRef.current;
    return () => {
      observer.disconnect();
      map.remove();
      markers.clear();
      mapRef.current = null;
      routesRef.current = null;
    };
  }, []);

  useEffect(() => {
    const layer = routesRef.current;
    if (!layer) return;
    layer.clearLayers();

    for (const marker of markersRef.current.values()) delete marker.dataset.routeRole;

    for (const leg of routeLegs) {
      const points = leg.map(toLatLng);
      L.polyline(points, { color: "#fffdf7", weight: 9, interactive: false }).addTo(layer);
      const trace = L.polyline(points, {
        color: "#7c28a4",
        weight: 5,
        interactive: false,
        className: styles.routeTrace,
      }).addTo(layer);
      trace.getElement()?.setAttribute("pathLength", "1");
    }

    for (const [index, code] of activeStops.entries()) {
      const landmark = campusLandmark(code);
      const marker = landmark && markersRef.current.get(landmark.code);
      if (marker) {
        marker.dataset.routeRole = index === 0 ? "origin" : index === activeStops.length - 1 ? "destination" : "stop";
      }
    }
  }, [activeStops, routeLegs]);

  function fitRoute() {
    const bounds = L.latLngBounds(routeLegs.flat().map(toLatLng));
    for (const code of activeStops) {
      const landmark = campusLandmark(code);
      if (landmark) bounds.extend(toLatLng(landmark.pin));
    }
    mapRef.current?.fitBounds(bounds, { padding: [48, 48], maxZoom: 0, animate: allowsMapMotion() });
  }

  return (
    <div className={styles.mapFrame}>
      <div ref={container} className={styles.mapSurface} role="region" aria-label="Interactive FUNAAB campus map" />
      <div className={styles.mapActions}>
        {routeLegs.length > 0 ? (
          <button type="button" className={styles.mapReset} onClick={fitRoute}>
            Fit route
          </button>
        ) : null}
        <button
          type="button"
          className={styles.mapReset}
          onClick={() => mapRef.current?.fitBounds(imageBounds, { animate: allowsMapMotion() })}
        >
          Full map
        </button>
      </div>
    </div>
  );
}
