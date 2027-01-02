"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  MapPin,
  RefreshCw,
  Route,
  Building2,
  BarChart3,
  Clock,
  Plus,
  CheckCircle2,
  XCircle,
  ExternalLink,
  Search,
  Navigation,
  ShieldCheck,
  AlertTriangle,
  Coffee,
} from "lucide-react";
import { FieldMap } from "@/components/fieldSales/FieldMap";
import {
  createFieldInstitution,
  getFieldHistory,
  getFieldInstitutions,
  getFieldLive,
  getFieldReports,
  getFieldSessions,
  getFieldVisits,
  toggleFieldInstitution,
} from "@/actions/fieldSales";

function extractLatLngFromMapsUrl(raw = "") {
  const text = raw.trim();
  if (!text) return null;
  // Matches @lat,lng or ?q=lat,lng or ll=lat,lng or plain "lat, lng"
  const atMatch = text.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (atMatch) {
    return { latitude: Number(atMatch[1]), longitude: Number(atMatch[2]) };
  }
  const qMatch = text.match(/(?:q|ll)=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (qMatch) {
    return { latitude: Number(qMatch[1]), longitude: Number(qMatch[2]) };
  }
  const plainMatch = text.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (plainMatch) {
    return { latitude: Number(plainMatch[1]), longitude: Number(plainMatch[2]) };
  }
  return null;
}

function fmtTime(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function fmtDuration(mins) {
  if (!mins && mins !== 0) return "—";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export function FieldSalesClient({
  initialLive = { liveLocations: [], activeSessions: [], employees: [] },
  initialSessions = [],
  initialVisits = [],
  initialInstitutions = [],
  initialReports = [],
}) {
  const [tab, setTab] = useState("live");
  const [live, setLive] = useState(initialLive);
  const [sessions, setSessions] = useState(initialSessions);
  const [visits, setVisits] = useState(initialVisits);
  const [institutions, setInstitutions] = useState(initialInstitutions);
  const [reports, setReports] = useState(initialReports);
  const [tabLoading, setTabLoading] = useState(false);

  const loadedTabsRef = useRef({ live: true });
  const routeCacheRef = useRef(new Map());

  // Live map search/filter/focus
  const [repQuery, setRepQuery] = useState("");
  const [repFilter, setRepFilter] = useState("all"); // all | on_duty | moving | off_duty
  const [focusTarget, setFocusTarget] = useState(null);

  // Route playback state
  const [routeData, setRouteData] = useState({
    sessionId: "",
    employeeName: "",
    points: [],
    stops: [],
    visits: [],
    distanceKm: 0,
    idleMinutes: 0,
    movingMinutes: 0,
  });
  const [routeFocus, setRouteFocus] = useState(null);

  // Reports date filter
  const [reportRange, setReportRange] = useState({ from: "", to: "" });
  const [loadingReports, setLoadingReports] = useState(false);

  const [refreshing, setRefreshing] = useState(false);

  // Institution creation + interactive map picker
  const [newInst, setNewInst] = useState({
    name: "",
    contactPerson: "",
    phone: "",
    address: "",
    latitude: null,
    longitude: null,
  });
  const [mapsUrlInput, setMapsUrlInput] = useState("");

  async function refreshLive(silent = false) {
    if (!silent) setRefreshing(true);
    try {
      const data = await getFieldLive();
      setLive(data);
    } catch (err) {
      if (!silent) toast.error(err.message);
    } finally {
      if (!silent) setRefreshing(false);
    }
  }

  const employees = live.employees || [];
  const onDutyCount = employees.filter((e) => e.isOnDuty).length;

  // Smart polling: pause when tab hidden, 15s when reps on duty, 60s when idle
  useEffect(() => {
    if (tab !== "live") return;
    const intervalMs = onDutyCount > 0 ? 15000 : 60000;
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      refreshLive(true);
    }, intervalMs);

    const onVisibility = () => {
      if (!document.hidden) refreshLive(true);
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [tab, onDutyCount]);

  async function handleTabChange(nextTab) {
    setTab(nextTab);
    if (loadedTabsRef.current[nextTab]) return;

    setTabLoading(true);
    try {
      if (nextTab === "routes") {
        const rows = await getFieldSessions();
        setSessions(rows);
      } else if (nextTab === "visits") {
        const rows = await getFieldVisits();
        setVisits(rows);
      } else if (nextTab === "institutions") {
        const [instRows, reportRows] = await Promise.all([
          getFieldInstitutions(),
          getFieldReports(reportRange),
        ]);
        setInstitutions(instRows);
        setReports(reportRows);
      }
      loadedTabsRef.current[nextTab] = true;
    } catch (err) {
      toast.error(err.message);
    } finally {
      setTabLoading(false);
    }
  }

  async function handleViewRoute(sessionId, employeeName = "") {
    try {
      if (!loadedTabsRef.current.routes) {
        const rows = await getFieldSessions();
        setSessions(rows);
        loadedTabsRef.current.routes = true;
      }

      const cached = routeCacheRef.current.get(sessionId);
      const res = cached || (await getFieldHistory({ sessionId }));
      if (!cached) {
        const sess = sessions.find((s) => s.id === sessionId);
        if (sess?.status === "COMPLETED") {
          routeCacheRef.current.set(sessionId, res);
        }
      }

      setRouteData({ sessionId, employeeName, ...res });
      setRouteFocus(null);
      setTab("routes");
      if (!res.points?.length) {
        toast.info("No GPS breadcrumbs recorded for this session yet.");
      }
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function handleFilterReports(e) {
    e.preventDefault();
    setLoadingReports(true);
    try {
      const next = await getFieldReports(reportRange);
      setReports(next);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoadingReports(false);
    }
  }

  function handleMapsUrlChange(val) {
    setMapsUrlInput(val);
    const parsed = extractLatLngFromMapsUrl(val);
    if (parsed) {
      setNewInst((prev) => ({
        ...prev,
        latitude: parsed.latitude,
        longitude: parsed.longitude,
      }));
      toast.success(
        `Coordinates extracted: ${parsed.latitude.toFixed(5)}, ${parsed.longitude.toFixed(5)}`,
      );
    }
  }

  async function handleCreateInstitution(e) {
    e.preventDefault();
    try {
      const created = await createFieldInstitution(newInst);
      setInstitutions((prev) => [...prev, created]);
      setNewInst({
        name: "",
        contactPerson: "",
        phone: "",
        address: "",
        latitude: null,
        longitude: null,
      });
      setMapsUrlInput("");
      toast.success("Institution added");
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function handleToggleInst(inst) {
    try {
      const updated = await toggleFieldInstitution(inst.id, !inst.isActive);
      setInstitutions((prev) =>
        prev.map((i) => (i.id === updated.id ? updated : i)),
      );
      toast.success(updated.isActive ? "Institution activated" : "Institution paused");
    } catch (err) {
      toast.error(err.message);
    }
  }

  const filteredEmployees = useMemo(() => {
    const q = repQuery.trim().toLowerCase();
    return employees.filter((emp) => {
      if (repFilter === "on_duty" && !emp.isOnDuty) return false;
      if (repFilter === "off_duty" && emp.isOnDuty) return false;
      if (repFilter === "moving" && !emp.liveLocation?.isMoving) return false;
      if (!q) return true;
      return (
        emp.name?.toLowerCase().includes(q) ||
        emp.email?.toLowerCase().includes(q) ||
        emp.liveLocation?.placeName?.toLowerCase().includes(q)
      );
    });
  }, [employees, repQuery, repFilter]);

  const liveMarkers = useMemo(
    () =>
      filteredEmployees
        .filter(
          (emp) =>
            typeof emp.liveLocation?.latitude === "number" &&
            typeof emp.liveLocation?.longitude === "number",
        )
        .map((emp) => {
          const loc = emp.liveLocation;
          const stale = (loc.staleMinutes ?? 0) > 10;
          const status = stale ? "stale" : loc.isMoving ? "moving" : "stationary";
          const speedKmh =
            typeof loc.speed === "number" ? Math.round(loc.speed * 3.6) : 0;
          return {
            id: emp.id,
            latitude: loc.latitude,
            longitude: loc.longitude,
            status,
            label: emp.name || "Field Rep",
            placeName: loc.placeName || null,
            sublabel: `${loc.isMoving ? `Moving (${speedKmh} km/h)` : "Stationary"} • ${fmtTime(loc.capturedAt || loc.updatedAt)}${stale ? ` (${loc.staleMinutes}m ago)` : ""}`,
          };
        }),
    [filteredEmployees],
  );

  const movingCount = employees.filter((e) => e.liveLocation?.isMoving).length;
  const verifiedVisitCount = visits.filter(
    (v) => v.verificationStatus === "VERIFIED",
  ).length;

  return (
    <div className="space-y-6 p-4 md:p-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <MapPin className="w-6 h-6 text-primary" />
            Field Sales Operations
          </h1>
          <p className="text-sm text-muted-foreground">
            Live team map, stop & idle detection, geofence-verified visits, and rep scorecards.
          </p>
        </div>
        <button
          onClick={() => refreshLive(false)}
          disabled={refreshing}
          className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium hover:bg-muted cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
          Refresh Live
        </button>
      </div>

      {/* Top KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border bg-card p-3.5">
          <div className="text-xs text-muted-foreground">On-Duty Reps</div>
          <div className="mt-1 text-2xl font-bold">
            {onDutyCount}
            <span className="text-sm font-normal text-muted-foreground">
              {" "}
              / {employees.length}
            </span>
          </div>
        </div>
        <div className="rounded-xl border bg-card p-3.5">
          <div className="text-xs text-muted-foreground">Moving Right Now</div>
          <div className="mt-1 text-2xl font-bold text-emerald-600">
            {movingCount}
          </div>
        </div>
        <div className="rounded-xl border bg-card p-3.5">
          <div className="text-xs text-muted-foreground">Recent Visits</div>
          <div className="mt-1 text-2xl font-bold">{visits.length}</div>
        </div>
        <div className="rounded-xl border bg-card p-3.5">
          <div className="text-xs text-muted-foreground">Geofence Verified</div>
          <div className="mt-1 text-2xl font-bold text-primary">
            {verifiedVisitCount}
            <span className="text-sm font-normal text-muted-foreground">
              {" "}
              / {visits.length}
            </span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b pb-2">
        {[
          { id: "live", label: "Live Map", icon: MapPin },
          { id: "routes", label: "Routes & Stops", icon: Route },
          { id: "visits", label: "Visits & Geofence", icon: Clock },
          { id: "institutions", label: "Institutions & Scorecard", icon: Building2 },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => handleTabChange(t.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium cursor-pointer ${
                tab === t.id
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted"
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tabLoading && (
        <div className="rounded-xl border bg-muted/30 px-4 py-3 text-xs text-muted-foreground">
          Loading {tab} data...
        </div>
      )}

      {/* LIVE MAP TAB */}
      {tab === "live" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-2">
            <FieldMap
              markers={liveMarkers}
              focusTarget={focusTarget}
              height="480px"
            />
            <p className="text-xs text-muted-foreground">
              Click any rep card on the right to fly directly to their location on the map.
            </p>
          </div>

          <div className="space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-muted-foreground" />
              <input
                value={repQuery}
                onChange={(e) => setRepQuery(e.target.value)}
                placeholder="Search rep or area..."
                className="w-full rounded-lg border bg-background pl-9 pr-3 py-2 text-sm"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { id: "all", label: `All (${employees.length})` },
                { id: "on_duty", label: `On Duty (${onDutyCount})` },
                { id: "moving", label: `Moving (${movingCount})` },
                { id: "off_duty", label: "Off Duty" },
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => setRepFilter(f.id)}
                  className={`rounded-full px-2.5 py-1 text-xs font-medium cursor-pointer ${
                    repFilter === f.id
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground hover:bg-muted/80"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="space-y-2.5 max-h-[390px] overflow-y-auto pr-1">
              {filteredEmployees.length === 0 ? (
                <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                  No matching field representatives.
                </div>
              ) : (
                filteredEmployees.map((emp) => {
                  const loc = emp.liveLocation;
                  const speedKmh =
                    typeof loc?.speed === "number"
                      ? Math.round(loc.speed * 3.6)
                      : 0;
                  const isFocused = focusTarget?.id === emp.id;

                  return (
                    <div
                      key={emp.id}
                      onClick={() => {
                        if (loc) {
                          setFocusTarget({
                            id: emp.id,
                            latitude: loc.latitude,
                            longitude: loc.longitude,
                            ts: Date.now(),
                          });
                        } else {
                          toast.info("No live GPS ping for this rep yet.");
                        }
                      }}
                      className={`rounded-xl border bg-card p-3.5 space-y-1.5 transition cursor-pointer hover:border-primary/60 ${
                        isFocused ? "ring-2 ring-primary/40 border-primary" : ""
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm truncate">
                          {emp.name}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium shrink-0 ${
                            emp.isOnDuty
                              ? loc?.isMoving
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                : "bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
                              : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {emp.isOnDuty
                            ? loc?.isMoving
                              ? `Moving • ${speedKmh} km/h`
                              : "On Duty"
                            : "Off Duty"}
                        </span>
                      </div>

                      {loc ? (
                        <>
                          <div className="text-xs font-medium text-foreground flex items-start gap-1.5">
                            <Navigation className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                            <span>
                              {loc.placeName ||
                                `${loc.latitude.toFixed(5)}, ${loc.longitude.toFixed(5)}`}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-0.5">
                            <span>
                              Ping {fmtTime(loc.capturedAt || loc.updatedAt)}
                              {loc.staleMinutes > 5
                                ? ` (${loc.staleMinutes}m ago)`
                                : ""}
                              {loc.accuracy > 100
                                ? ` • Low GPS (±${Math.round(loc.accuracy)}m)`
                                : ""}
                            </span>
                            <div
                              className="flex items-center gap-2"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {emp.activeSession?.sessionId && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleViewRoute(
                                      emp.activeSession.sessionId,
                                      emp.name,
                                    )
                                  }
                                  className="text-primary hover:underline font-medium cursor-pointer"
                                >
                                  Route
                                </button>
                              )}
                              <a
                                href={`https://www.google.com/maps?q=${loc.latitude},${loc.longitude}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 text-primary hover:underline font-medium"
                              >
                                Maps <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>
                          </div>
                        </>
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          No live GPS ping yet
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* ROUTES & STOPS TAB */}
      {tab === "routes" && (
        <div className="space-y-6">
          {routeData.points?.length > 0 && (
            <div className="grid gap-4 lg:grid-cols-3">
              <div className="lg:col-span-2 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="font-semibold">
                    {routeData.employeeName
                      ? `${routeData.employeeName} — `
                      : ""}
                    Route ({routeData.pointCount} pts)
                  </span>
                  <div className="flex items-center gap-3 text-xs font-semibold">
                    <span className="text-primary">
                      {routeData.distanceKm} km
                    </span>
                    <span className="text-emerald-600">
                      Moving: {fmtDuration(routeData.movingMinutes)}
                    </span>
                    <span className="text-amber-600">
                      Stopped: {fmtDuration(routeData.idleMinutes)}
                    </span>
                  </div>
                </div>
                <FieldMap
                  routePoints={routeData.points}
                  stops={routeData.stops || []}
                  visitMarkers={routeData.visits || []}
                  focusTarget={routeFocus}
                  height="380px"
                />
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Coffee className="w-3.5 h-3.5 text-amber-500" />
                  Detected Stops ≥10m ({routeData.stops?.length || 0})
                </h3>
                {(routeData.stops || []).length === 0 ? (
                  <div className="rounded-xl border border-dashed p-4 text-xs text-muted-foreground">
                    No stationary stops ≥ 10 minutes detected in this shift.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
                    {routeData.stops.map((s, idx) => (
                      <div
                        key={idx}
                        onClick={() =>
                          setRouteFocus({
                            latitude: s.latitude,
                            longitude: s.longitude,
                            ts: Date.now(),
                          })
                        }
                        className="rounded-xl border bg-card p-3 text-xs space-y-1 cursor-pointer hover:border-amber-500/60"
                      >
                        <div className="flex items-center justify-between font-semibold">
                          <span className="text-amber-600">
                            Stopped {fmtDuration(s.durationMinutes)}
                          </span>
                          <span className="text-muted-foreground">
                            {fmtTime(s.startedAt)} – {fmtTime(s.endedAt)}
                          </span>
                        </div>
                        <div className="text-foreground">
                          {s.placeName ||
                            `${s.latitude.toFixed(5)}, ${s.longitude.toFixed(5)}`}
                        </div>
                        <a
                          href={`https://www.google.com/maps?q=${s.latitude},${s.longitude}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-primary hover:underline"
                        >
                          Open in Google Maps <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border bg-card">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Started</th>
                  <th className="px-4 py-3">Ended</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Route</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {sessions.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-8 text-center text-muted-foreground"
                    >
                      No duty sessions recorded yet.
                    </td>
                  </tr>
                ) : (
                  sessions.map((s) => (
                    <tr key={s.id} className="hover:bg-muted/20">
                      <td className="px-4 py-3 font-medium">
                        {s.employeeName || s.employeeEmail}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {new Date(s.startedAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {s.endedAt
                          ? new Date(s.endedAt).toLocaleString()
                          : "Active"}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold">
                        {s.status}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() =>
                            handleViewRoute(
                              s.id,
                              s.employeeName || s.employeeEmail,
                            )
                          }
                          className="text-xs font-medium text-primary hover:underline cursor-pointer"
                        >
                          View Route & Stops
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VISITS & GEOFENCE TAB */}
      {tab === "visits" && (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/40 text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Institution</th>
                <th className="px-4 py-3">Geofence Check</th>
                <th className="px-4 py-3">Check-In / Out</th>
                <th className="px-4 py-3">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {visits.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-8 text-center text-muted-foreground"
                  >
                    No institution visits recorded yet.
                  </td>
                </tr>
              ) : (
                visits.map((v) => (
                  <tr key={v.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3 font-medium">{v.employeeName}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{v.institutionName}</div>
                      <div className="text-xs text-muted-foreground">
                        {v.institutionAddress || v.checkInPlaceName || "—"}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {v.verificationStatus === "VERIFIED" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Verified ({v.distanceMeters}m)
                        </span>
                      ) : v.verificationStatus === "MISMATCH" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 font-medium text-red-700 dark:bg-red-950/60 dark:text-red-300">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Mismatch (
                          {v.distanceMeters >= 1000
                            ? `${(v.distanceMeters / 1000).toFixed(1)} km`
                            : `${v.distanceMeters}m`}
                          )
                        </span>
                      ) : (
                        <span className="rounded-full bg-muted px-2.5 py-0.5 text-muted-foreground">
                          Unverified
                        </span>
                      )}
                      {typeof v.checkInLatitude === "number" && (
                        <div className="mt-1">
                          <a
                            href={`https://www.google.com/maps?q=${v.checkInLatitude},${v.checkInLongitude}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 text-primary hover:underline"
                          >
                            Check-in pin <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div>In: {new Date(v.checkInAt).toLocaleString()}</div>
                      <div className="text-muted-foreground">
                        Out:{" "}
                        {v.checkOutAt
                          ? new Date(v.checkOutAt).toLocaleString()
                          : "Checked In"}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs max-w-xs truncate">
                      {v.notes || "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* INSTITUTIONS & DAILY SCORECARD TAB */}
      {tab === "institutions" && (
        <div className="space-y-8">
          {/* Daily Rep Scorecard */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-base font-semibold flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-primary" /> Daily Rep Scorecard
              </h2>
              <form
                onSubmit={handleFilterReports}
                className="flex flex-wrap items-center gap-2 text-xs"
              >
                <input
                  type="date"
                  value={reportRange.from}
                  onChange={(e) =>
                    setReportRange((r) => ({ ...r, from: e.target.value }))
                  }
                  className="rounded-lg border bg-background px-2.5 py-1.5"
                />
                <span className="text-muted-foreground">to</span>
                <input
                  type="date"
                  value={reportRange.to}
                  onChange={(e) =>
                    setReportRange((r) => ({ ...r, to: e.target.value }))
                  }
                  className="rounded-lg border bg-background px-2.5 py-1.5"
                />
                <button
                  type="submit"
                  disabled={loadingReports}
                  className="rounded-lg bg-primary px-3 py-1.5 font-medium text-primary-foreground cursor-pointer"
                >
                  {loadingReports ? "Loading..." : "Apply"}
                </button>
              </form>
            </div>

            <div className="overflow-x-auto rounded-xl border bg-card">
              <table className="w-full text-sm">
                <thead className="border-b bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Shifts</th>
                    <th className="px-4 py-3">Duty Hours</th>
                    <th className="px-4 py-3">Distance</th>
                    <th className="px-4 py-3">Moving / Idle</th>
                    <th className="px-4 py-3">Visits (Done)</th>
                    <th className="px-4 py-3">Geofence</th>
                    <th className="px-4 py-3">First → Last Ping</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {reports.map((r) => (
                    <tr key={r.employeeId} className="hover:bg-muted/20">
                      <td className="px-4 py-3 font-medium">{r.name}</td>
                      <td className="px-4 py-3">{r.totalSessions}</td>
                      <td className="px-4 py-3 font-semibold">{r.totalHours}h</td>
                      <td className="px-4 py-3 text-primary font-semibold">
                        {r.totalDistanceKm ?? 0} km
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span className="text-emerald-600 font-medium">
                          {fmtDuration(r.movingMinutes ?? 0)}
                        </span>{" "}
                        /{" "}
                        <span className="text-amber-600 font-medium">
                          {fmtDuration(r.idleMinutes ?? 0)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {r.completedVisits}/{r.totalVisits}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span className="text-emerald-600 font-medium">
                          {r.verifiedVisits ?? 0} OK
                        </span>
                        {(r.mismatchedVisits ?? 0) > 0 && (
                          <span className="ml-1.5 text-red-600 font-medium">
                            • {r.mismatchedVisits} Mismatch
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {fmtTime(r.firstPingAt)} → {fmtTime(r.lastPingAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Institutions + Interactive Map Picker */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-4">
              <h2 className="text-base font-semibold flex items-center gap-2">
                <Building2 className="w-4 h-4 text-primary" /> Add Institution
              </h2>
              <form
                onSubmit={handleCreateInstitution}
                className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2"
              >
                <input
                  required
                  placeholder="Institution Name *"
                  value={newInst.name}
                  onChange={(e) =>
                    setNewInst({ ...newInst, name: e.target.value })
                  }
                  className="rounded-lg border bg-background px-3 py-2 text-sm sm:col-span-2"
                />
                <input
                  placeholder="Contact Person"
                  value={newInst.contactPerson}
                  onChange={(e) =>
                    setNewInst({ ...newInst, contactPerson: e.target.value })
                  }
                  className="rounded-lg border bg-background px-3 py-2 text-sm"
                />
                <input
                  placeholder="Phone"
                  value={newInst.phone}
                  onChange={(e) =>
                    setNewInst({ ...newInst, phone: e.target.value })
                  }
                  className="rounded-lg border bg-background px-3 py-2 text-sm"
                />
                <input
                  placeholder="Address"
                  value={newInst.address}
                  onChange={(e) =>
                    setNewInst({ ...newInst, address: e.target.value })
                  }
                  className="rounded-lg border bg-background px-3 py-2 text-sm sm:col-span-2"
                />
                <input
                  placeholder="Paste Google Maps URL (auto-fills coordinates)"
                  value={mapsUrlInput}
                  onChange={(e) => handleMapsUrlChange(e.target.value)}
                  className="rounded-lg border bg-background px-3 py-2 text-sm sm:col-span-2"
                />
                <div className="sm:col-span-2 text-xs text-muted-foreground flex items-center justify-between">
                  <span>
                    {newInst.latitude != null
                      ? `Pinned: ${newInst.latitude.toFixed(5)}, ${newInst.longitude.toFixed(5)}`
                      : "Click on the map on the right to drop pin (enables geofence check)"}
                  </span>
                  {newInst.latitude != null && (
                    <button
                      type="button"
                      onClick={() =>
                        setNewInst((p) => ({
                          ...p,
                          latitude: null,
                          longitude: null,
                        }))
                      }
                      className="text-red-500 hover:underline cursor-pointer"
                    >
                      Clear pin
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground sm:col-span-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Add Institution
                </button>
              </form>

              <div className="space-y-2 max-h-72 overflow-y-auto">
                {institutions.map((inst) => (
                  <div
                    key={inst.id}
                    className="flex items-center justify-between rounded-xl border bg-card p-3 text-sm"
                  >
                    <div>
                      <div className="font-medium">{inst.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {inst.contactPerson || "—"} • {inst.phone || "—"}
                        {inst.latitude != null && (
                          <span className="ml-2 text-emerald-600">• GPS Pinned</span>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() => handleToggleInst(inst)}
                      className="inline-flex items-center gap-1 text-xs font-medium cursor-pointer"
                    >
                      {inst.isActive ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600">
                          <CheckCircle2 className="w-4 h-4" /> Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-muted-foreground">
                          <XCircle className="w-4 h-4" /> Paused
                        </span>
                      )}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <h2 className="text-base font-semibold">
                Click Map to Pin Institution Coordinates
              </h2>
              <FieldMap
                selectable
                selectedCoord={
                  newInst.latitude != null
                    ? {
                        latitude: newInst.latitude,
                        longitude: newInst.longitude,
                      }
                    : null
                }
                onSelectCoord={(coord) =>
                  setNewInst((prev) => ({
                    ...prev,
                    latitude: coord.latitude,
                    longitude: coord.longitude,
                  }))
                }
                height="420px"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
