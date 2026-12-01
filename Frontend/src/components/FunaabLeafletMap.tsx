"use client";

import { useEffect, useRef } from "react";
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

export function FunaabLeafletMap({ activeStops, onSelectStop }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const routesRef = useRef<L.LayerGroup | null>(null);
  const selectRef = useRef(onSelectStop);

  useEffect(() => {
    selectRef.current = onSelectStop;
  }, [onSelectStop]);

  useEffect(() => {
    if (!container.current) return;

    const map = L.map(container.current, {
      crs: L.CRS.Simple,
      minZoom: -4,
      maxZoom: 2,
      zoomSnap: 0.25,
      scrollWheelZoom: false,
    });
    mapRef.current = map;
    L.imageOverlay(CAMPUS_IMAGE.url, imageBounds, { alt: "Illustrated FUNAAB campus map" }).addTo(map);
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
      L.circleMarker(toLatLng(landmark.pin), {
        radius: 5, color: "#fffdf7", weight: 2, fillColor: "#475569", fillOpacity: 1,
      }).bindPopup(popup).bindTooltip(landmark.name).addTo(map);
    }

    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container.current);
    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      routesRef.current = null;
    };
  }, []);

  useEffect(() => {
    const layer = routesRef.current;
    if (!layer) return;
    layer.clearLayers();

    for (const leg of traceCampusStops(activeStops)) {
      const points = leg.map(toLatLng);
      L.polyline(points, { color: "#fffdf7", weight: 8, interactive: false }).addTo(layer);
      L.polyline(points, { color: "#7c28a4", weight: 4.5, interactive: false }).addTo(layer);
    }

    for (const [index, code] of activeStops.entries()) {
      const landmark = campusLandmark(code);
      if (!landmark) continue;
      const color = index === 0 ? "#14532d" : index === activeStops.length - 1 ? "#7c28a4" : "#475569";
      L.circleMarker(toLatLng(landmark.pin), {
        radius: 8, color: "#fffdf7", weight: 2, fillColor: color, fillOpacity: 1, interactive: false,
      }).addTo(layer);
    }
  }, [activeStops]);

  return (
    <div className={styles.mapFrame}>
      <div ref={container} className={styles.mapSurface} role="region" aria-label="Interactive FUNAAB campus map" />
      <button type="button" className={styles.mapReset} onClick={() => mapRef.current?.fitBounds(imageBounds)}>
        Reset map view
      </button>
    </div>
  );
}
