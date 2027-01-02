"use client";

import { useEffect, useRef, useState } from "react";
import { Maximize2 } from "lucide-react";

const DEFAULT_CENTER = [27.1767, 78.0081]; // Agra

function esc(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function initials(name = "") {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || "")
      .join("") || "FS"
  );
}

export function FieldMap({
  markers = [],
  routePoints = [],
  stops = [],
  visitMarkers = [],
  focusTarget = null,
  selectable = false,
  selectedCoord = null,
  onSelectCoord = null,
  height = "420px",
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);
  const boundsRef = useRef([]);
  const markerByIdRef = useRef(new Map());
  const onSelectRef = useRef(onSelectCoord);
  onSelectRef.current = onSelectCoord;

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

  // Optional click-to-pick coordinate handler for Institution Picker
  useEffect(() => {
    if (!ready || !mapRef.current) return;
    const map = mapRef.current;
    const handler = (e) => {
      if (!selectable || !onSelectRef.current) return;
      onSelectRef.current({
        latitude: Number(e.latlng.lat.toFixed(6)),
        longitude: Number(e.latlng.lng.toFixed(6)),
      });
    };
    map.on("click", handler);
    return () => {
      map.off("click", handler);
    };
  }, [ready, selectable]);

  // Render markers, routes, stops, visits, and picker pin
  useEffect(() => {
    if (!ready || !window.L || !mapRef.current || !layerGroupRef.current) return;
    const L = window.L;
    const group = layerGroupRef.current;
    group.clearLayers();
    markerByIdRef.current.clear();

    const bounds = [];

    // 1. Live / Employee Markers
    for (const m of markers) {
      if (typeof m.latitude !== "number" || typeof m.longitude !== "number") continue;
      const latLng = [m.latitude, m.longitude];
      bounds.push(latLng);

      const badgeColor =
        m.status === "moving"
          ? "#10b981"
          : m.status === "stale"
            ? "#6b7280"
            : "#0ea5e9";
      const pulse =
        m.status === "moving"
          ? `<span style="position:absolute;inset:-4px;border-radius:9999px;background:${badgeColor};opacity:0.35;animation:ping 1.5s cubic-bezier(0,0,0.2,1) infinite;"></span>`
          : "";

      const icon = L.divIcon({
        className: "custom-rep-pin",
        html: `<div style="position:relative;display:flex;align-items:center;gap:4px;">
          <div style="position:relative;width:30px;height:30px;border-radius:9999px;background:${badgeColor};color:#fff;font-weight:700;font-size:11px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.35);">${pulse}${esc(initials(m.label))}</div>
          <span style="background:rgba(15,23,42,0.88);color:#fff;padding:2px 6px;border-radius:6px;font-size:11px;font-weight:600;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,0.25);">${esc(m.label || "Rep")}</span>
        </div>`,
        iconSize: [120, 32],
        iconAnchor: [15, 15],
      });

      const mapsUrl = `https://www.google.com/maps?q=${m.latitude},${m.longitude}`;
      const popupHtml = `<div style="min-width:180px;font-family:system-ui,sans-serif;font-size:12px;">
        <div style="font-weight:700;font-size:13px;margin-bottom:2px;">${esc(m.label || "Employee")}</div>
        ${m.placeName ? `<div style="color:#0f172a;margin-bottom:3px;">${esc(m.placeName)}</div>` : ""}
        ${m.sublabel ? `<div style="color:#64748b;margin-bottom:6px;">${esc(m.sublabel)}</div>` : ""}
        <a href="${mapsUrl}" target="_blank" rel="noopener noreferrer" style="color:#0284c7;font-weight:600;text-decoration:none;">Open in Google Maps &rarr;</a>
      </div>`;

      const marker = L.marker(latLng, { icon }).bindPopup(popupHtml).addTo(group);
      if (m.id) markerByIdRef.current.set(m.id, marker);
    }

    // 2. Route Polyline
    if (routePoints.length > 0) {
      const latLngs = routePoints.map((p) => [p.latitude, p.longitude]);
      bounds.push(...latLngs);
      L.polyline(latLngs, { color: "#0ea5e9", weight: 4, opacity: 0.85 }).addTo(group);
      L.circleMarker(latLngs[0], {
        radius: 7,
        color: "#16a34a",
        fillColor: "#22c55e",
        fillOpacity: 1,
      })
        .bindPopup("<strong>Shift Start</strong>")
        .addTo(group);
      L.circleMarker(latLngs[latLngs.length - 1], {
        radius: 7,
        color: "#dc2626",
        fillColor: "#ef4444",
        fillOpacity: 1,
      })
        .bindPopup("<strong>Latest / End</strong>")
        .addTo(group);
    }

    // 3. Stationary Stops
    for (const s of stops) {
      if (typeof s.latitude !== "number" || typeof s.longitude !== "number") continue;
      const latLng = [s.latitude, s.longitude];
      bounds.push(latLng);
      const icon = L.divIcon({
        className: "custom-stop-pin",
        html: `<div style="background:#f59e0b;color:#fff;font-weight:700;font-size:10px;padding:2px 6px;border-radius:9999px;border:2px solid #fff;box-shadow:0 2px 5px rgba(0,0,0,0.3);white-space:nowrap;">${s.durationMinutes}m stop</div>`,
        iconSize: [70, 22],
        iconAnchor: [35, 11],
      });
      const startStr = new Date(s.startedAt).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
      const endStr = new Date(s.endedAt).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
      const mapsUrl = `https://www.google.com/maps?q=${s.latitude},${s.longitude}`;
      L.marker(latLng, { icon })
        .bindPopup(
          `<div style="font-size:12px;"><strong>Stopped ${s.durationMinutes} mins</strong><br/>${esc(s.placeName || `${s.latitude.toFixed(4)}, ${s.longitude.toFixed(4)}`)}<br/><span style="color:#64748b;">${startStr} – ${endStr}</span><br/><a href="${mapsUrl}" target="_blank" rel="noopener noreferrer" style="color:#0284c7;font-weight:600;">Google Maps &rarr;</a></div>`,
        )
        .addTo(group);
    }

    // 4. Visit Markers
    for (const v of visitMarkers) {
      const lat = v.checkInLatitude ?? v.institutionLatitude;
      const lng = v.checkInLongitude ?? v.institutionLongitude;
      if (typeof lat !== "number" || typeof lng !== "number") continue;
      const latLng = [lat, lng];
      bounds.push(latLng);
      const color =
        v.verificationStatus === "VERIFIED"
          ? "#16a34a"
          : v.verificationStatus === "MISMATCH"
            ? "#dc2626"
            : "#7c3aed";
      const icon = L.divIcon({
        className: "custom-visit-pin",
        html: `<div style="width:22px;height:22px;border-radius:9999px;background:${color};color:#fff;font-weight:700;font-size:11px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 5px rgba(0,0,0,0.3);">V</div>`,
        iconSize: [22, 22],
        iconAnchor: [11, 11],
      });
      L.marker(latLng, { icon })
        .bindPopup(
          `<div style="font-size:12px;"><strong>${esc(v.institutionName || "Visit")}</strong><br/>Status: ${esc(v.verificationStatus || "UNVERIFIED")}${v.distanceMeters != null ? ` (${v.distanceMeters}m away)` : ""}</div>`,
        )
        .addTo(group);
    }

    // 5. Selectable Picker Pin
    if (
      selectable &&
      selectedCoord &&
      typeof selectedCoord.latitude === "number" &&
      typeof selectedCoord.longitude === "number"
    ) {
      const latLng = [selectedCoord.latitude, selectedCoord.longitude];
      bounds.push(latLng);
      const pickerMarker = L.marker(latLng, { draggable: true })
        .bindPopup("Selected Institution Location (drag to adjust)")
        .addTo(group);
      pickerMarker.on("dragend", (ev) => {
        const pos = ev.target.getLatLng();
        onSelectRef.current?.({
          latitude: Number(pos.lat.toFixed(6)),
          longitude: Number(pos.lng.toFixed(6)),
        });
      });
    }

    boundsRef.current = bounds;
    if (bounds.length > 0 && !focusTarget) {
      mapRef.current.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
    }
  }, [ready, markers, routePoints, stops, visitMarkers, selectable, selectedCoord, focusTarget]);

  // Fly to focused employee / stop / point
  useEffect(() => {
    if (!ready || !mapRef.current || !focusTarget) return;
    if (
      typeof focusTarget.latitude !== "number" ||
      typeof focusTarget.longitude !== "number"
    ) {
      return;
    }
    mapRef.current.flyTo([focusTarget.latitude, focusTarget.longitude], 16, {
      duration: 0.6,
    });
    if (focusTarget.id) {
      const marker = markerByIdRef.current.get(focusTarget.id);
      marker?.openPopup();
    }
  }, [ready, focusTarget]);

  function handleFitAll() {
    if (!mapRef.current) return;
    if (boundsRef.current.length > 0) {
      mapRef.current.fitBounds(boundsRef.current, { padding: [36, 36], maxZoom: 15 });
    } else {
      mapRef.current.setView(DEFAULT_CENTER, 12);
    }
  }

  return (
    <div className="relative w-full">
      <div
        ref={containerRef}
        style={{ height }}
        className={`w-full rounded-xl border bg-muted/30 overflow-hidden z-0 ${
          selectable ? "cursor-crosshair" : ""
        }`}
      />
      <button
        type="button"
        onClick={handleFitAll}
        title="Fit all markers"
        className="absolute top-3 right-3 z-10 inline-flex items-center gap-1.5 rounded-lg border bg-background/95 px-2.5 py-1.5 text-xs font-medium shadow-sm hover:bg-muted cursor-pointer"
      >
        <Maximize2 className="w-3.5 h-3.5" />
        Fit All
      </button>
    </div>
  );
}
