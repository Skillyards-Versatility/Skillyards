"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Users,
  Zap,
  Loader2,
  RefreshCw,
  Phone,
  Mail,
  ShieldCheck,
  ChevronRight,
  ExternalLink,
  CheckCircle2,
  RotateCcw,
} from "lucide-react";
import { crmApi } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { getStatusBadgeClass, formatStatusLabel } from "@/lib/status";
import {
  loadRoutingConfig,
  saveRoutingConfig,
  assignLeadWithConfig,
  appendRoutingLogs,
  CUSTOM_LEADS_STORAGE_KEY,
} from "@/lib/leadRoutingEngine";

const QUEUE_ASSIGNMENTS_KEY = "skillyards_queue_assignments_v1";

const FALLBACK_QUEUE_ITEMS = [
  {
    id: "lead-101",
    fullName: "Aarav Sharma",
    normalizedPhone: "+91 98765 43210",
    normalizedEmail: "aarav.sharma@example.com",
    enquiryCourse: "Full Stack Web Development (MERN)",
    status: "new",
    createdAt: new Date(Date.now() - 3600000 * 2).toISOString(),
  },
  {
    id: "lead-102",
    fullName: "Ananya Iyer",
    normalizedPhone: "+91 98123 45678",
    normalizedEmail: "ananya.iyer@example.com",
    enquiryCourse: "Data Science & Applied AI",
    status: "new",
    createdAt: new Date(Date.now() - 3600000 * 5).toISOString(),
  },
  {
    id: "lead-103",
    fullName: "Rohan Verma",
    normalizedPhone: "+91 97234 56789",
    normalizedEmail: "rohan.v@example.com",
    enquiryCourse: "Cloud & DevOps Engineering",
    status: "new",
    createdAt: new Date(Date.now() - 3600000 * 8).toISOString(),
  },
];

function loadQueueAssignments() {
  if (typeof window === "undefined") return {};
  try {
    const raw = JSON.parse(localStorage.getItem(QUEUE_ASSIGNMENTS_KEY) || "{}");
    return raw && typeof raw === "object" ? raw : {};
  } catch (_) {
    return {};
  }
}

function saveQueueAssignment(lead, assignmentMeta) {
  if (typeof window === "undefined" || !lead?.id) return;
  try {
    const map = loadQueueAssignments();
    map[lead.id] = {
      ...assignmentMeta,
      leadSnapshot: {
        ...lead,
        assignedToUserId: assignmentMeta.assignedToUserId,
        assignedToUserName: assignmentMeta.assignedToUserName,
      },
      assignedAt: new Date().toISOString(),
    };
    localStorage.setItem(QUEUE_ASSIGNMENTS_KEY, JSON.stringify(map));

    // Sync with custom leads pipeline storage if this lead exists there
    const custom = JSON.parse(localStorage.getItem(CUSTOM_LEADS_STORAGE_KEY) || "[]");
    if (Array.isArray(custom) && custom.some((l) => l.id === lead.id)) {
      const updatedCustom = custom.map((l) =>
        l.id === lead.id
          ? {
              ...l,
              assignedToUserId: assignmentMeta.assignedToUserId,
              assignedToUserName: assignmentMeta.assignedToUserName,
            }
          : l
      );
      localStorage.setItem(CUSTOM_LEADS_STORAGE_KEY, JSON.stringify(updatedCustom));
    }

    window.dispatchEvent(new Event("skillyards-crm-alerts-updated"));
  } catch (_) {}
}

export default function CallQueuePage() {
  const searchParams = useSearchParams();
  const { user } = useAuth();

  // Active tab: 'unassigned' | 'my_queue' | 'teams'
  const [activeTab, setActiveTab] = useState(() => {
    const t = searchParams.get("tab");
    return t && ["unassigned", "my_queue", "teams"].includes(t) ? t : "unassigned";
  });

  useEffect(() => {
    const t = searchParams.get("tab");
    setActiveTab(t && ["unassigned", "my_queue", "teams"].includes(t) ? t : "unassigned");
  }, [searchParams]);

  const [queueItems, setQueueItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [teams, setTeams] = useState([]);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const buildFallbackTeamsFromRouting = () => {
    const routingCfg = loadRoutingConfig();
    return [
      {
        id: "team-1",
        name: "Admissions Core Team (Alpha)",
        memberCount: routingCfg.reps.length,
        members: routingCfg.reps.map((r) => ({
          userId: r.id,
          name: r.name,
          role: r.role,
          activeLeads: r.currentLoad || 0,
          capacityLimit: r.capacityCap || 25,
          isAtCapacity: (r.currentLoad || 0) >= (r.capacityCap || 25),
        })),
      },
    ];
  };

  const getFilteredFallbackQueue = (tab) => {
    const assignments = loadQueueAssignments();

    // Include any unassigned custom leads stored locally
    let customUnassigned = [];
    if (typeof window !== "undefined") {
      try {
        const storedCustom = JSON.parse(localStorage.getItem(CUSTOM_LEADS_STORAGE_KEY) || "[]");
        if (Array.isArray(storedCustom)) {
          customUnassigned = storedCustom.filter((l) => !l.assignedToUserName);
        }
      } catch (_) {}
    }

    const basePool = [
      ...customUnassigned,
      ...FALLBACK_QUEUE_ITEMS.filter(
        (b) => !customUnassigned.some((c) => c.id === b.id)
      ),
    ];

    if (tab === "unassigned") {
      return basePool.filter((item) => !assignments[item.id]);
    }

    if (tab === "my_queue") {
      const currentUserId = user?.id || "user-self";
      const currentUserName = user?.name || "";
      return Object.values(assignments)
        .filter(
          (entry) =>
            entry.mode === "claimed" ||
            entry.assignedToUserId === currentUserId ||
            (currentUserName && entry.assignedToUserName === currentUserName)
        )
        .map((entry) => entry.leadSnapshot)
        .filter(Boolean);
    }

    return [];
  };

  const fetchQueue = async () => {
    try {
      setLoading(true);
      const assignments = loadQueueAssignments();

      if (activeTab === "teams") {
        let teamsData = [];
        try {
          teamsData = await crmApi.getTeams();
        } catch (_) {}
        setTeams(
          Array.isArray(teamsData) && teamsData.length > 0
            ? teamsData
            : buildFallbackTeamsFromRouting()
        );
      } else {
        let apiItems = null;
        let apiTotal = 0;
        try {
          const res = await crmApi.getQueue({ type: activeTab });
          if (res?.items) {
            apiItems = res.items.filter((item) =>
              activeTab === "unassigned" ? !assignments[item.id] : true
            );
            apiTotal = apiItems.length;
          }
        } catch (err) {
          console.warn("Could not load queue from backend, using persisted local queue:", err.message);
        }

        if (apiItems && apiItems.length > 0) {
          setQueueItems(apiItems);
          setTotal(apiTotal);
        } else {
          const fallbackItems = getFilteredFallbackQueue(activeTab);
          setQueueItems(fallbackItems);
          setTotal(fallbackItems.length);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQueue();
  }, [activeTab, user?.id, user?.name]);

  const handleClaimLead = async (lead) => {
    const leadId = lead.id;
    const assigneeId = user?.id || "user-self";
    const assigneeName = user?.name || "You (Claimed)";

    try {
      setActionLoadingId(leadId);
      try {
        await crmApi.claimLead(leadId);
      } catch (_) {}

      saveQueueAssignment(lead, {
        mode: "claimed",
        assignedToUserId: assigneeId,
        assignedToUserName: assigneeName,
      });

      appendRoutingLogs([
        {
          id: `log-claim-${Date.now()}-${leadId}`,
          type: "LEAD_CLAIMED",
          leadName: lead.fullName,
          course: lead.enquiryCourse || "General",
          fromRep: "Unassigned Queue",
          toRep: assigneeName,
          reason: "Manually claimed from Sales Call & Assignment Queue",
          timestamp: new Date().toISOString(),
        },
      ]);

      setQueueItems((prev) => prev.filter((item) => item.id !== leadId));
      setTotal((prev) => Math.max(0, prev - 1));
      showToast(`Claimed "${lead.fullName}" -> moved to My Call Queue!`);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleAutoAssign = async (lead) => {
    const leadId = lead.id;
    try {
      setActionLoadingId(leadId);
      let assignedRepName = "";
      let assignedRepId = "";
      let reasonLabel = "";

      try {
        const res = await crmApi.autoAssignLead(leadId);
        if (res?.assigned && res?.rep?.name) {
          assignedRepName = res.rep.name;
          assignedRepId = res.rep.id || "user-1";
          reasonLabel = "Backend Round-Robin Engine";
        }
      } catch (_) {}

      // Fallback / local persistence via Auto Lead Routing Engine
      if (!assignedRepName) {
        const routingCfg = loadRoutingConfig();
        const { assignment, updatedConfig } = assignLeadWithConfig(lead, routingCfg);
        saveRoutingConfig(updatedConfig);
        assignedRepName = assignment.assignedToUserName;
        assignedRepId = assignment.assignedToUserId;
        reasonLabel = assignment.ruleLabel;
      }

      saveQueueAssignment(lead, {
        mode: "auto",
        assignedToUserId: assignedRepId,
        assignedToUserName: assignedRepName,
      });

      appendRoutingLogs([
        {
          id: `log-qauto-${Date.now()}-${leadId}`,
          type: "LEAD_AUTO_ROUTED",
          leadName: lead.fullName,
          course: lead.enquiryCourse || "General",
          fromRep: "Unassigned Queue",
          toRep: assignedRepName,
          reason: reasonLabel,
          timestamp: new Date().toISOString(),
        },
      ]);

      setQueueItems((prev) => prev.filter((item) => item.id !== leadId));
      setTotal((prev) => Math.max(0, prev - 1));
      showToast(`Auto-routed "${lead.fullName}" -> ${assignedRepName} (${reasonLabel})`);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleResetDemoQueue = () => {
    if (typeof window === "undefined") return;
    localStorage.removeItem(QUEUE_ASSIGNMENTS_KEY);
    fetchQueue();
    showToast("Demo queue pool restored!");
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#0c1316] text-white border border-[#D97706]/45 shadow-2xl flex items-center gap-2 text-xs font-semibold">
          <CheckCircle2 className="w-4 h-4 text-[#25D366]" />
          <span>{toast}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#D97706]/15 border border-[#D97706]/25 text-[#D97706] flex items-center justify-center shadow-xs">
              <Users className="w-4 h-4" />
            </div>
            <h1 className="crm-page-title">Sales Call & Assignment Queue</h1>
          </div>
          <p className="crm-page-subtitle">
            Fair round-robin routing engine protecting team capacity and accelerating lead response time.
          </p>
        </div>

        <button
          onClick={fetchQueue}
          className="crm-btn-secondary self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh Queue</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="crm-tab-bar">
        <button
          onClick={() => setActiveTab("unassigned")}
          className={activeTab === "unassigned" ? "crm-tab-active" : "crm-tab-inactive"}
        >
          <span>Unassigned Pool</span>
          {activeTab === "unassigned" && total > 0 && (
            <span className="crm-tab-badge-active">
              {total}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab("my_queue")}
          className={activeTab === "my_queue" ? "crm-tab-active" : "crm-tab-inactive"}
        >
          <span>My Call Queue</span>
          {activeTab === "my_queue" && total > 0 && (
            <span className="crm-tab-badge-active">
              {total}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab("teams")}
          className={activeTab === "teams" ? "crm-tab-active" : "crm-tab-inactive"}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Team Capacity & Roster</span>
        </button>
      </div>

      {/* Queue Body */}
      {loading ? (
        <div className="py-24 flex flex-col items-center justify-center text-[#7e939a] gap-2">
          <Loader2 className="w-6 h-6 animate-spin text-[#D97706]" />
          <span className="text-xs">Fetching queue items...</span>
        </div>
      ) : activeTab === "teams" ? (
        /* Team Capacity Tab */
        <div className="space-y-6">
          {teams.length === 0 ? (
            <div className="crm-panel p-12 text-center text-[#7e939a] text-xs bg-[#FAF6EE] border border-[rgba(71,86,87,0.18)] rounded-2xl">
              No active sales teams configured yet.
            </div>
          ) : (
            teams.map((team) => (
              <div
                key={team.id}
                className="p-5 bg-[#FAF6EE] border border-[rgba(71,86,87,0.18)] shadow-sm hover:shadow-md transition-all rounded-2xl space-y-4"
              >
                <div className="flex items-center justify-between border-b border-[rgba(71,86,87,0.14)] pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-[#1C2527]">{team.name}</h3>
                    <p className="text-[11px] text-[#5A6E71]">
                      {team.memberCount} active sales representatives assigned
                    </p>
                  </div>
                  <span className="crm-badge crm-badge-success">
                    Active Routing
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {team.members?.map((member) => {
                    const ratio = Math.min(
                      Math.round((member.activeLeads / (member.capacityLimit || 50)) * 100),
                      100
                    );
                    const isFull = member.isAtCapacity;

                    return (
                      <div
                        key={member.userId}
                        className="p-4 rounded-xl bg-white border border-[rgba(71,86,87,0.16)] shadow-xs space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#1C2527] to-[#2D3A3D] text-[#FAF6EE] font-bold text-[11px] flex items-center justify-center shadow-xs">
                              {member.name.charAt(0).toUpperCase()}
                            </div>
                            <span className="font-bold text-[#1C2527] text-xs">{member.name}</span>
                          </div>
                          <span
                            className={isFull ? "crm-badge crm-badge-danger" : "crm-badge crm-badge-success"}
                          >
                            {isFull ? "At Capacity" : "Available"}
                          </span>
                        </div>

                        <div className="text-[11px] text-[#5A6E71]">
                          Role: <span className="text-[#1C2527] font-semibold capitalize">{member.role}</span>
                        </div>

                        {/* Workload Progress Bar */}
                        <div className="space-y-1 bg-[#FAF6EE] p-2.5 rounded-lg border border-[rgba(71,86,87,0.1)]">
                          <div className="flex justify-between text-[10px] text-[#5A6E71]">
                            <span>Active Leads</span>
                            <span className="font-mono text-[#1C2527] font-bold">
                              {member.activeLeads} / {member.capacityLimit || 50}
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-[#E2D9CC] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                isFull ? "bg-[#B84A4A]" : ratio > 75 ? "bg-[#B07238]" : "bg-[#2E7559]"
                              }`}
                              style={{ width: `${ratio}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      ) : queueItems.length === 0 ? (
        /* Empty State */
        <div className="crm-panel p-16 text-center space-y-3 max-w-lg mx-auto bg-[#FAF6EE] border border-[rgba(71,86,87,0.18)] shadow-sm rounded-2xl">
          <div className="w-12 h-12 rounded-2xl bg-[#D97706]/15 border border-[#D97706]/25 text-[#D97706] flex items-center justify-center mx-auto shadow-xs">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-[#1C2527]">
            {activeTab === "unassigned"
              ? "All Prospects Are Assigned"
              : "Your Call Queue is Clear"}
          </h3>
          <p className="text-xs text-[#5A6E71] leading-relaxed">
            {activeTab === "unassigned"
              ? "Every prospect has been routed to an active representative. New submissions will appear here if capacity limits are reached."
              : "You have no claimed leads yet. Claim a prospect from the Unassigned Pool to see it here."}
          </p>
          {activeTab === "unassigned" && (
            <button
              type="button"
              onClick={handleResetDemoQueue}
              className="crm-btn-secondary !py-1.5 !px-3 text-xs mx-auto inline-flex items-center gap-1.5 mt-2 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restore Demo Pool</span>
            </button>
          )}
        </div>
      ) : (
        /* Queue Table / List */
        <div className="bg-[#FAF6EE] border border-[rgba(71,86,87,0.18)] shadow-sm rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="crm-table">
              <thead className="crm-thead">
                <tr>
                  <th className="crm-th">Prospect Name</th>
                  <th className="crm-th">Phone</th>
                  <th className="crm-th">Email</th>
                  <th className="crm-th">Status</th>
                  <th className="crm-th">Created</th>
                  <th className="crm-th text-right">Queue Action</th>
                </tr>
              </thead>
              <tbody className="crm-tbody">
                {queueItems.map((item) => {
                  const isProcessing = actionLoadingId === item.id;

                  return (
                    <tr key={item.id} className="crm-tr group">
                      <td className="crm-td">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#1C2527] to-[#2D3A3D] text-[#FAF6EE] font-bold text-xs flex items-center justify-center shrink-0 shadow-xs">
                            {(item.fullName || "U").charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <Link
                              href={`/leads/${item.id}`}
                              className="crm-lead-link flex items-center gap-1.5 font-bold text-sm"
                            >
                              <span>{item.fullName || "Unnamed"}</span>
                              <ExternalLink className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity text-[#D97706]" />
                            </Link>
                            {item.enquiryCourse && (
                              <span className="text-[11px] text-[#5A6E71] block">
                                {item.enquiryCourse}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="crm-td">
                        <div className="flex items-center gap-1.5 font-mono text-xs text-[#1C2527]">
                          <Phone className="w-3.5 h-3.5 text-[#7e939a]" />
                          <span>{item.normalizedPhone || "-"}</span>
                        </div>
                      </td>
                      <td className="crm-td">
                        <div className="flex items-center gap-1.5 text-xs text-[#5A6E71]">
                          <Mail className="w-3.5 h-3.5 text-[#7e939a]" />
                          <span>{item.normalizedEmail || "-"}</span>
                        </div>
                      </td>
                      <td className="crm-td">
                        <span className={getStatusBadgeClass(item.status)}>
                          {formatStatusLabel(item.status)}
                        </span>
                      </td>
                      <td className="crm-td text-xs text-[#5A6E71]">
                        {new Date(item.createdAt).toLocaleDateString()}
                      </td>
                      <td className="crm-td text-right">
                        {activeTab === "unassigned" ? (
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => handleClaimLead(item)}
                              disabled={isProcessing}
                              className="crm-btn-primary !py-1 !px-2.5 text-[11px] cursor-pointer"
                            >
                              {isProcessing ? "Claiming..." : "Claim"}
                            </button>
                            <button
                              onClick={() => handleAutoAssign(item)}
                              disabled={isProcessing}
                              className="crm-btn-secondary !py-1 !px-2 text-[11px] cursor-pointer"
                              title="Assign via Auto Lead Routing & Round-Robin Engine"
                            >
                              <Zap className="w-3 h-3 text-[#B07238]" />
                              <span>Auto</span>
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-end gap-1.5">
                            <Link
                              href={`/leads/${item.id}`}
                              className="crm-btn-secondary !py-1 !px-2.5 text-[11px]"
                            >
                              <span>Open</span>
                              <ChevronRight className="w-3 h-3" />
                            </Link>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
