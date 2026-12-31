"use client";

import { useEffect, useState } from "react";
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
} from "lucide-react";
import { FieldMap } from "@/components/fieldSales/FieldMap";
import {
  createFieldInstitution,
  getFieldHistory,
  getFieldLive,
  getFieldReports,
  getFieldSessions,
  getFieldVisits,
  toggleFieldInstitution,
} from "@/actions/fieldSales";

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
  const [routeData, setRouteData] = useState({
    sessionId: "",
    points: [],
    distanceKm: 0,
  });
  const [refreshing, setRefreshing] = useState(false);

  const [newInst, setNewInst] = useState({
    name: "",
    contactPerson: "",
    phone: "",
    address: "",
  });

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

  useEffect(() => {
    if (tab !== "live") return;
    const timer = setInterval(() => refreshLive(true), 15000);
    return () => clearInterval(timer);
  }, [tab]);

  async function handleViewRoute(sessionId) {
    try {
      const res = await getFieldHistory({ sessionId });
      setRouteData({ sessionId, ...res });
      if (!res.points?.length) {
        toast.info("No GPS breadcrumbs recorded for this session yet.");
      }
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function handleCreateInstitution(e) {
    e.preventDefault();
    try {
      const created = await createFieldInstitution(newInst);
      setInstitutions((prev) => [...prev, created]);
      setNewInst({ name: "", contactPerson: "", phone: "", address: "" });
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

  const liveMarkers = (live.liveLocations || []).map((loc) => ({
    latitude: loc.latitude,
    longitude: loc.longitude,
    label: loc.name || "Field Rep",
    sublabel: `Updated ${new Date(loc.capturedAt || loc.updatedAt).toLocaleTimeString()}`,
  }));

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <MapPin className="w-6 h-6 text-primary" />
            Field Sales Operations
          </h1>
          <p className="text-sm text-muted-foreground">
            Live GPS map, route playback, institution visits, and attendance reports.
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

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b pb-2">
        {[
          { id: "live", label: "Live Map", icon: MapPin },
          { id: "routes", label: "Attendance & Routes", icon: Route },
          { id: "visits", label: "Visits", icon: Clock },
          { id: "institutions", label: "Institutions & Reports", icon: Building2 },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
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

      {tab === "live" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <FieldMap markers={liveMarkers} height="440px" />
          </div>
          <div className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Field Representatives ({live.employees?.length || 0})
            </h2>
            {(live.employees || []).length === 0 ? (
              <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                No OUTSIDE_SALES employees found.
              </div>
            ) : (
              live.employees.map((emp) => (
                <div
                  key={emp.id}
                  className="rounded-xl border bg-card p-4 space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm">{emp.name}</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        emp.isOnDuty
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {emp.isOnDuty ? "On Duty" : "Off Duty"}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">{emp.email}</p>
                  {emp.liveLocation ? (
                    <p className="text-xs text-primary">
                      {emp.liveLocation.latitude.toFixed(5)},{" "}
                      {emp.liveLocation.longitude.toFixed(5)} •{" "}
                      {new Date(emp.liveLocation.capturedAt).toLocaleTimeString()}
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground">No live ping</p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === "routes" && (
        <div className="space-y-6">
          {routeData.points?.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold">
                  Route Playback ({routeData.pointCount} GPS points)
                </span>
                <span className="text-primary font-bold">
                  Distance: {routeData.distanceKm} km
                </span>
              </div>
              <FieldMap routePoints={routeData.points} height="340px" />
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
                    <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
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
                        {s.endedAt ? new Date(s.endedAt).toLocaleString() : "Active"}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold">{s.status}</td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => handleViewRoute(s.id)}
                          className="text-xs font-medium text-primary hover:underline cursor-pointer"
                        >
                          View Route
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

      {tab === "visits" && (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/40 text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Institution</th>
                <th className="px-4 py-3">Check-In</th>
                <th className="px-4 py-3">Check-Out</th>
                <th className="px-4 py-3">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {visits.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                    No institution visits recorded yet.
                  </td>
                </tr>
              ) : (
                visits.map((v) => (
                  <tr key={v.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3 font-medium">{v.employeeName}</td>
                    <td className="px-4 py-3">
                      <div>{v.institutionName}</div>
                      <div className="text-xs text-muted-foreground">
                        {v.institutionAddress}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {new Date(v.checkInAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {v.checkOutAt ? new Date(v.checkOutAt).toLocaleString() : "Checked In"}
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

      {tab === "institutions" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-4">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <Building2 className="w-4 h-4 text-primary" /> Institutions ({institutions.length})
            </h2>
            <form
              onSubmit={handleCreateInstitution}
              className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2"
            >
              <input
                required
                placeholder="Institution Name *"
                value={newInst.name}
                onChange={(e) => setNewInst({ ...newInst, name: e.target.value })}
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
                onChange={(e) => setNewInst({ ...newInst, phone: e.target.value })}
                className="rounded-lg border bg-background px-3 py-2 text-sm"
              />
              <input
                placeholder="Address"
                value={newInst.address}
                onChange={(e) => setNewInst({ ...newInst, address: e.target.value })}
                className="rounded-lg border bg-background px-3 py-2 text-sm sm:col-span-2"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground sm:col-span-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Add Institution
              </button>
            </form>

            <div className="space-y-2 max-h-96 overflow-y-auto">
              {institutions.map((inst) => (
                <div
                  key={inst.id}
                  className="flex items-center justify-between rounded-xl border bg-card p-3 text-sm"
                >
                  <div>
                    <div className="font-medium">{inst.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {inst.contactPerson || "—"} • {inst.phone || "—"}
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

          <div className="space-y-4">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-primary" /> Employee Performance
            </h2>
            <div className="overflow-x-auto rounded-xl border bg-card">
              <table className="w-full text-sm">
                <thead className="border-b bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Shifts</th>
                    <th className="px-4 py-3">Hours</th>
                    <th className="px-4 py-3">Visits</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {reports.map((r) => (
                    <tr key={r.employeeId}>
                      <td className="px-4 py-3 font-medium">{r.name}</td>
                      <td className="px-4 py-3">{r.totalSessions}</td>
                      <td className="px-4 py-3">{r.totalHours}h</td>
                      <td className="px-4 py-3">
                        {r.completedVisits}/{r.totalVisits}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
