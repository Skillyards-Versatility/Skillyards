"use client";

import { useEffect, useRef, useState } from "react";

const DEFAULT_CENTER = [27.1767, 78.0081]; // Agra

export function FieldMap({ markers = [], routePoints = [], height = "380px" }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      if (typeof window === "undefined") return;

      if (!document.getElementById("leaflet-css")) {
        const link = document.createElement("link");
        link.id = "leaflet-css";
        link.rel = "stylesheet";
        link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
        document.head.appendChild(link);
      }

      if (!window.L) {
        await new Promise((resolve, reject) => {
          const existing = document.getElementById("leaflet-js");
          if (existing) {
            existing.addEventListener("load", resolve, { once: true });
            return;
          }
          const script = document.createElement("script");
          script.id = "leaflet-js";
          script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
          script.onload = resolve;
          script.onerror = reject;
          document.body.appendChild(script);
        });
      }

      if (cancelled || !containerRef.current || !window.L) return;

      if (!mapRef.current) {
        const L = window.L;
        const map = L.map(containerRef.current).setView(DEFAULT_CENTER, 12);
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "&copy; OpenStreetMap contributors",
          maxZoom: 19,
        }).addTo(map);
        mapRef.current = map;
        layerGroupRef.current = L.layerGroup().addTo(map);
      }
      setReady(true);
    }

    init().catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!ready || !window.L || !mapRef.current || !layerGroupRef.current) return;
    const L = window.L;
    const group = layerGroupRef.current;
    group.clearLayers();

    const bounds = [];

    for (const m of markers) {
      if (typeof m.latitude !== "number" || typeof m.longitude !== "number") continue;
      const latLng = [m.latitude, m.longitude];
      bounds.push(latLng);
      L.marker(latLng)
        .bindPopup(
          `<strong>${m.label || "Employee"}</strong><br/>${m.sublabel || ""}`,
        )
        .addTo(group);
    }

    if (routePoints.length > 0) {
      const latLngs = routePoints.map((p) => [p.latitude, p.longitude]);
      bounds.push(...latLngs);
      L.polyline(latLngs, { color: "#00adb5", weight: 4 }).addTo(group);
      const start = latLngs[0];
      const end = latLngs[latLngs.length - 1];
      L.circleMarker(start, { radius: 6, color: "#16a34a" })
        .bindPopup("Shift Start")
        .addTo(group);
      L.circleMarker(end, { radius: 6, color: "#dc2626" })
        .bindPopup("Latest / End")
        .addTo(group);
    }

    if (bounds.length > 0) {
      mapRef.current.fitBounds(bounds, { padding: [30, 30], maxZoom: 15 });
    }
  }, [ready, markers, routePoints]);

  return (
    <div
      ref={containerRef}
      style={{ height }}
      className="w-full rounded-xl border bg-muted/30 overflow-hidden z-0"
    />
  );
}
