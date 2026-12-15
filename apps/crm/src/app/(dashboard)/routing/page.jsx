"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  GitBranch,
  Users,
  Clock,
  ShieldAlert,
  Play,
  Plus,
  Trash2,
  CheckCircle2,
  Zap,
  RotateCw,
  Sliders,
  ArrowRight,
  AlertTriangle,
  Sparkles,
  Power,
} from "lucide-react";
import { crmApi } from "@/lib/api";
import {
  loadRoutingConfig,
  saveRoutingConfig,
  cloneDefaultRoutingConfig,
  assignLeadWithConfig,
  evaluateLeadSlaStatuses,
  escalateBreachedLeads,
  loadRoutingLogs,
  appendRoutingLogs,
  CUSTOM_LEADS_STORAGE_KEY,
} from "@/lib/leadRoutingEngine";

const SEEDED_UNATTENDED_DEMO = [
  {
    id: "lead-102",
    fullName: "Ananya Iyer",
    normalizedPhone: "+91 98123 45678",
    status: "new",
    assignedToUserId: "user-2",
    assignedToUserName: "Vikram Malhotra",
    createdAt: new Date(Date.now() - 28 * 60000).toISOString(),
    enquiryCourse: "Data Science & AI",
  },
  {
    id: "lead-108",
    fullName: "Karanveer Singh",
    normalizedPhone: "+91 97111 44556",
    status: "new",
    assignedToUserId: "user-1",
    assignedToUserName: "Priya Patel",
    createdAt: new Date(Date.now() - 4 * 60000).toISOString(),
    enquiryCourse: "Full Stack Web Development (MERN)",
  },
];

export default function LeadRoutingPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [config, setConfig] = useState(() => cloneDefaultRoutingConfig());
  const [logs, setLogs] = useState([]);
  const [unattendedLeads, setUnattendedLeads] = useState(SEEDED_UNATTENDED_DEMO);
  const [activeTab, setActiveTab] = useState(() => {
    const t = searchParams.get("tab");
    return t && ["rules", "capacity", "sla"].includes(t) ? t : "rules";
  }); // rules | capacity | sla
  const [toast, setToast] = useState(null);
  const [nowTick, setNowTick] = useState(() => Date.now());

  // Add New Course Rule form state
  const [newRuleLabel, setNewRuleLabel] = useState("");
  const [newRuleKeywords, setNewRuleKeywords] = useState("");
  const [newRuleRepId, setNewRuleRepId] = useState("user-1");

  // Routing Simulator state
  const [simName, setSimName] = useState("Siddharth Joshi");
  const [simCourse, setSimCourse] = useState("Full Stack Web Development (MERN)");
  const [simResult, setSimResult] = useState(null);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const refreshLocalState = () => {
    setConfig(loadRoutingConfig());
    setLogs(loadRoutingLogs());

    try {
      const custom = JSON.parse(localStorage.getItem(CUSTOM_LEADS_STORAGE_KEY) || "[]");
      const customArr = Array.isArray(custom) ? custom : [];
      const existingIds = new Set(customArr.map((l) => l.id));
      const merged = [
        ...customArr,
        ...SEEDED_UNATTENDED_DEMO.filter((d) => !existingIds.has(d.id)),
      ];
      setUnattendedLeads(merged);
    } catch (_) {
      setUnattendedLeads(SEEDED_UNATTENDED_DEMO);
    }
  };

  useEffect(() => {
    const t = searchParams.get("tab");
    const nextTab = t && ["rules", "capacity", "sla"].includes(t) ? t : "rules";
    setActiveTab(nextTab);
  }, [searchParams]);

  useEffect(() => {
    refreshLocalState();
    crmApi.getRouting().catch(() => {});

    const interval = setInterval(() => setNowTick(Date.now()), 15000);
    return () => clearInterval(interval);
  }, []);

  const persistConfig = async (nextConfig, toastMessage) => {
    setConfig(nextConfig);
    saveRoutingConfig(nextConfig);
    if (toastMessage) showToast(toastMessage);
    crmApi.saveRouting({ action: "ROUTING_RULES_UPDATED", config: nextConfig }).catch(() => {});
  };

  const slaEvaluations = useMemo(
    () => evaluateLeadSlaStatuses(unattendedLeads, config.slaMinutes, nowTick),
    [unattendedLeads, config.slaMinutes, nowTick]
  );

  const breachedCount = useMemo(
    () => slaEvaluations.filter((l) => l.isBreached).length,
    [slaEvaluations]
  );

  const poolSummary = useMemo(() => {
    const activeReps = config.reps.filter((r) => r.isActive);
    const totalLoad = config.reps.reduce((sum, r) => sum + (r.currentLoad || 0), 0);
    const totalCap = activeReps.reduce((sum, r) => sum + (r.capacityCap || 0), 0);
    const nextRep =
      config.reps[(config.roundRobinCursor || 0) % Math.max(1, config.reps.length)];
    return {
      activeCount: activeReps.length,
      totalReps: config.reps.length,
      totalLoad,
      totalCap,
      nextRep,
    };
  }, [config]);

  const handleToggleRule = (ruleId) => {
    const updated = {
      ...config,
      courseRules: config.courseRules.map((r) =>
        r.id === ruleId ? { ...r, enabled: !r.enabled } : r
      ),
    };
    persistConfig(updated, "Course routing rule updated");
  };

  const handleDeleteRule = (ruleId) => {
    const updated = {
      ...config,
      courseRules: config.courseRules.filter((r) => r.id !== ruleId),
    };
    persistConfig(updated, "Course rule removed");
  };

  const handleAddRule = (e) => {
    e.preventDefault();
    if (!newRuleLabel.trim() || !newRuleKeywords.trim()) return;
    const rep = config.reps.find((r) => r.id === newRuleRepId);
    const newRule = {
      id: `rule-${Date.now()}`,
      label: newRuleLabel.trim(),
      keywords: newRuleKeywords
        .split(",")
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean),
      targetRepId: newRuleRepId,
      teamName: rep?.team || "Sales Team",
      priority: config.courseRules.length + 1,
      enabled: true,
    };
    persistConfig(
      { ...config, courseRules: [...config.courseRules, newRule] },
      `Added rule: ${newRule.label}`
    );
    setNewRuleLabel("");
    setNewRuleKeywords("");
  };

  const handleToggleRepActive = (repId) => {
    const updated = {
      ...config,
      reps: config.reps.map((r) =>
        r.id === repId ? { ...r, isActive: !r.isActive } : r
      ),
    };
    persistConfig(updated, "Rep availability updated");
  };

  const handleUpdateRepCap = (repId, capVal) => {
    const num = Math.max(1, Math.min(500, Number(capVal) || 25));
    const updated = {
      ...config,
      reps: config.reps.map((r) =>
        r.id === repId ? { ...r, capacityCap: num } : r
      ),
    };
    persistConfig(updated);
  };

  const handleSimulateLead = (e) => {
    e.preventDefault();
    const { assignment, updatedConfig } = assignLeadWithConfig(
      { fullName: simName, enquiryCourse: simCourse },
      config
    );
    persistConfig(updatedConfig);

    const logEntry = {
      id: `log-sim-${Date.now()}`,
      type: "LEAD_AUTO_ROUTED",
      leadName: simName,
      course: simCourse,
      toRep: assignment.assignedToUserName,
      fromRep: "Incoming Web/CSV",
      reason: assignment.ruleLabel,
      timestamp: new Date().toISOString(),
    };
    appendRoutingLogs([logEntry]);
    setLogs(loadRoutingLogs());
    setSimResult(assignment);
    showToast(`Routed "${simName}" -> ${assignment.assignedToUserName}`);
  };

  const handleRunSlaEscalation = () => {
    const result = escalateBreachedLeads(unattendedLeads, config, Date.now());
    if (result.escalatedCount === 0) {
      showToast("All unattended leads are still within SLA window.");
      return;
    }

    persistConfig(result.updatedConfig);
    setUnattendedLeads(result.updatedLeads);

    // Update custom leads in localStorage so /leads reflects reassignment immediately
    try {
      const customOnly = result.updatedLeads.filter(
        (l) => !SEEDED_UNATTENDED_DEMO.some((d) => d.id === l.id) || l.slaEscalatedAt
      );
      localStorage.setItem(CUSTOM_LEADS_STORAGE_KEY, JSON.stringify(customOnly));
    } catch (_) {}

    appendRoutingLogs(result.logs);
    setLogs(loadRoutingLogs());

    crmApi
      .saveRouting({
        action: "SLA_ESCALATED",
        escalations: result.logs.map((l) => ({
          leadId: l.leadId,
          toRep: l.toRep,
        })),
      })
      .catch(() => {});

    showToast(`Auto-escalated ${result.escalatedCount} SLA-breached lead(s)!`);
  };

  return (
    <div className="space-y-6 pb-20">
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#0c1316] text-white border border-[#D97706]/45 shadow-2xl flex items-center gap-2 text-xs font-semibold">
          <CheckCircle2 className="w-4 h-4 text-[#25D366]" />
          <span>{toast}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="crm-page-title">Auto Lead Routing & SLA Assignment Engine</h1>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                config.enabled
                  ? "bg-emerald-500/15 text-[#2E7559] border-emerald-500/30"
                  : "bg-slate-200 text-slate-600 border-slate-300"
              }`}
            >
              {config.enabled ? "Engine Active" : "Paused"}
            </span>
          </div>
          <p className="crm-page-subtitle">
            Course-based rules, capacity-aware Round-Robin distribution & automatic {config.slaMinutes}-min unattended SLA escalation
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() =>
              persistConfig(
                { ...config, enabled: !config.enabled },
                `Routing Engine ${!config.enabled ? "Activated" : "Paused"}`
              )
            }
            className={`!py-1.5 !px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 border cursor-pointer transition-all ${
              config.enabled
                ? "bg-[#2E7559] text-white border-[#2E7559]"
                : "bg-white text-slate-700 border-slate-300"
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            <span>{config.enabled ? "Auto-Routing ON" : "Auto-Routing OFF"}</span>
          </button>

          <button
            type="button"
            onClick={handleRunSlaEscalation}
            className="crm-btn-primary !py-1.5 !px-3.5 text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Run SLA Check ({breachedCount} Breached)</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Scorecards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="crm-metric-card p-4 rounded-2xl bg-[#FAF6EE] border border-[rgba(71,86,87,0.18)]">
          <div className="flex items-center justify-between text-xs font-bold text-[#5A6E71] uppercase">
            <span>Routing Strategy</span>
            <GitBranch className="w-4 h-4 text-[#D97706]" />
          </div>
          <div className="mt-2 text-lg font-black text-[#1C2527] capitalize">
            {config.mode.replace(/_/g, " ")}
          </div>
          <p className="text-[11px] text-[#5A6E71] mt-1">
            Next RR turn: <span className="font-bold text-[#1C2527]">{poolSummary.nextRep?.name}</span>
          </p>
        </div>

        <div className="crm-metric-card p-4 rounded-2xl bg-[#FAF6EE] border border-[rgba(71,86,87,0.18)]">
          <div className="flex items-center justify-between text-xs font-bold text-[#5A6E71] uppercase">
            <span>Pool Capacity Load</span>
            <Users className="w-4 h-4 text-[#2E7559]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-[#1C2527]">
              {poolSummary.totalLoad}/{poolSummary.totalCap}
            </span>
            <span className="text-xs font-bold text-[#2E7559]">
              {poolSummary.activeCount}/{poolSummary.totalReps} reps active
            </span>
          </div>
          <p className="text-[11px] text-[#5A6E71] mt-1">Auto-skips reps at 100% cap</p>
        </div>

        <div className="crm-metric-card p-4 rounded-2xl bg-[#FAF6EE] border border-[rgba(71,86,87,0.18)]">
          <div className="flex items-center justify-between text-xs font-bold text-[#5A6E71] uppercase">
            <span>Unattended SLA Timer</span>
            <Clock className="w-4 h-4 text-[#D97706]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-[#1C2527]">{config.slaMinutes} mins</span>
            <span className="text-xs font-semibold text-[#D97706]">1st call window</span>
          </div>
          <p className="text-[11px] text-[#5A6E71] mt-1">Auto-reassigns if lead stays &quot;New&quot;</p>
        </div>

        <div className="crm-metric-card p-4 rounded-2xl bg-[#FAF6EE] border border-[rgba(71,86,87,0.18)]">
          <div className="flex items-center justify-between text-xs font-bold text-[#5A6E71] uppercase">
            <span>SLA Breaches Active</span>
            <AlertTriangle className={`w-4 h-4 ${breachedCount > 0 ? "text-rose-600" : "text-[#2E7559]"}`} />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className={`text-2xl font-black ${breachedCount > 0 ? "text-rose-600" : "text-[#2E7559]"}`}>
              {breachedCount}
            </span>
            <span className="text-xs font-semibold text-[#5A6E71]">
              of {slaEvaluations.length} new leads
            </span>
          </div>
          <p className="text-[11px] text-[#5A6E71] mt-1">Reassigned via escalation check</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-[rgba(71,86,87,0.18)] bg-white rounded-t-2xl px-2 pt-2 gap-1 overflow-x-auto">
        {[
          { key: "rules", label: "Course Rules & Simulator", icon: Sliders },
          { key: "capacity", label: `Rep Capacity Caps (${poolSummary.activeCount}/${poolSummary.totalReps})`, icon: Users },
          { key: "sla", label: `SLA Timer & Audit Logs (${breachedCount})`, icon: Clock },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setActiveTab(tab.key);
                router.replace(tab.key === "rules" ? "/routing" : `/routing?tab=${tab.key}`, {
                  scroll: false,
                });
              }}
              className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === tab.key
                  ? "text-[#D97706] border-[#D97706] bg-[#D97706]/10 rounded-t-xl"
                  : "text-[#5A6E71] border-transparent hover:text-[#1C2527]"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Course Rules + Live Routing Simulator */}
      {activeTab === "rules" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            {/* Engine Mode + SLA Selector */}
            <div className="p-5 rounded-2xl bg-[#FAF6EE] border border-[rgba(71,86,87,0.18)] space-y-4">
              <h3 className="text-sm font-bold text-[#1C2527]">Global Distribution Mode & SLA Threshold</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="crm-label text-xs font-bold">Routing Mode</label>
                  <select
                    value={config.mode}
                    onChange={(e) => persistConfig({ ...config, mode: e.target.value }, "Routing mode saved")}
                    className="crm-input text-xs bg-white"
                  >
                    <option value="hybrid">Hybrid (Course Rules -&gt; Round-Robin Fallback)</option>
                    <option value="round_robin">Strict Round-Robin Only (Capacity-Aware)</option>
                    <option value="course_only">Course Match Priority</option>
                  </select>
                </div>

                <div>
                  <label className="crm-label text-xs font-bold">Unattended Lead SLA Window</label>
                  <select
                    value={config.slaMinutes}
                    onChange={(e) =>
                      persistConfig(
                        { ...config, slaMinutes: Number(e.target.value) },
                        `SLA Timer set to ${e.target.value} minutes`
                      )
                    }
                    className="crm-input text-xs bg-white"
                  >
                    <option value={5}>5 Minutes (Ultra-Fast EdTech)</option>
                    <option value={10}>10 Minutes (Recommended)</option>
                    <option value={15}>15 Minutes (Standard)</option>
                    <option value={30}>30 Minutes (Relaxed)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Course-Based Rules List */}
            <div className="p-5 rounded-2xl bg-[#FAF6EE] border border-[rgba(71,86,87,0.18)] space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[#1C2527]">Course-Based Routing Rules</h3>
                  <p className="text-[11px] text-[#5A6E71]">
                    Matches course enquiry keywords first; if assigned rep is at cap, falls back to Round-Robin.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                {config.courseRules.map((rule) => {
                  const targetRep = config.reps.find((r) => r.id === rule.targetRepId);
                  return (
                    <div
                      key={rule.id}
                      className={`p-3.5 rounded-xl bg-white border flex items-center justify-between gap-3 ${
                        rule.enabled ? "border-[rgba(71,86,87,0.2)]" : "border-slate-200 opacity-60"
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded bg-[#D97706]/15 text-[#B45309] font-mono text-[10px] font-bold">
                            P{rule.priority}
                          </span>
                          <span className="text-xs font-bold text-[#1C2527]">{rule.label}</span>
                        </div>
                        <div className="text-[11px] text-[#5A6E71] flex items-center gap-1.5 flex-wrap">
                          <span>Keywords:</span>
                          {(rule.keywords || []).map((kw) => (
                            <span key={kw} className="px-1.5 py-0.2 rounded bg-[#FAF6EE] border border-[rgba(71,86,87,0.15)] font-mono text-[10px]">
                              {kw}
                            </span>
                          ))}
                          <span>-&gt;</span>
                          <span className="font-bold text-[#2E7559]">
                            {targetRep?.name || rule.teamName}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleRule(rule.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                            rule.enabled
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {rule.enabled ? "Active" : "Disabled"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRule(rule.id)}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Delete rule"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Add New Rule */}
              <form onSubmit={handleAddRule} className="pt-3 border-t border-[rgba(71,86,87,0.14)] grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={newRuleLabel}
                  onChange={(e) => setNewRuleLabel(e.target.value)}
                  placeholder="Rule name (e.g. Java -> Tech)"
                  className="crm-input text-xs bg-white"
                  required
                />
                <input
                  type="text"
                  value={newRuleKeywords}
                  onChange={(e) => setNewRuleKeywords(e.target.value)}
                  placeholder="Keywords (java, spring, backend)"
                  className="crm-input text-xs bg-white"
                  required
                />
                <div className="flex gap-2">
                  <select
                    value={newRuleRepId}
                    onChange={(e) => setNewRuleRepId(e.target.value)}
                    className="crm-input text-xs bg-white flex-1"
                  >
                    {config.reps.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                  <button type="submit" className="crm-btn-primary !py-1.5 !px-3 text-xs shrink-0">
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Right Column: Live Routing Test Simulator */}
          <div className="lg:col-span-5 space-y-4">
            <div className="p-5 rounded-2xl bg-white border border-[rgba(71,86,87,0.2)] shadow-xs space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b border-[rgba(71,86,87,0.12)]">
                <Zap className="w-4 h-4 text-[#D97706]" />
                <h3 className="text-sm font-bold text-[#1C2527]">Test Incoming Lead Routing</h3>
              </div>

              <form onSubmit={handleSimulateLead} className="space-y-3">
                <div>
                  <label className="crm-label text-xs font-bold">Prospect Name</label>
                  <input
                    type="text"
                    value={simName}
                    onChange={(e) => setSimName(e.target.value)}
                    className="crm-input text-xs"
                    required
                  />
                </div>
                <div>
                  <label className="crm-label text-xs font-bold">Course Enquiry</label>
                  <select
                    value={simCourse}
                    onChange={(e) => setSimCourse(e.target.value)}
                    className="crm-input text-xs"
                  >
                    <option value="Full Stack Web Development (MERN)">Full Stack Web Development (MERN)</option>
                    <option value="Data Science & Applied AI">Data Science & Applied AI</option>
                    <option value="UI/UX & Product Design">UI/UX & Product Design</option>
                    <option value="Cloud & DevOps Engineering">Cloud & DevOps Engineering</option>
                    <option value="General Tech Career Counselling">General Tech Career Counselling (Unmatched -&gt; Round-Robin)</option>
                  </select>
                </div>

                <button
                  type="submit"
                  className="w-full crm-btn-primary !py-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Simulate Auto-Assignment</span>
                </button>
              </form>

              {simResult && (
                <div className="p-3.5 rounded-xl bg-[#FAF6EE] border border-[#2E7559]/30 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#2E7559] flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5" /> Assigned Successfully
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white border text-[10px] font-mono">
                      {simResult.strategy}
                    </span>
                  </div>
                  <div className="text-sm font-black text-[#1C2527]">
                    Owner: {simResult.assignedToUserName} ({simResult.assignedTeamName})
                  </div>
                  <div className="text-[11px] text-[#5A6E71]">
                    Rule Applied: <span className="font-semibold text-[#1C2527]">{simResult.ruleLabel}</span>
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-[rgba(71,86,87,0.12)] flex items-center justify-between text-[11px] text-[#5A6E71]">
                <span>Works automatically on New Lead &amp; CSV Import</span>
                <Link href="/leads" className="text-[#D97706] font-bold hover:underline flex items-center gap-1">
                  Open Leads <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Rep Capacity & Round-Robin Queue */}
      {activeTab === "capacity" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {config.reps.map((rep, idx) => {
            const pct = Math.min(100, Math.round(((rep.currentLoad || 0) / Math.max(1, rep.capacityCap)) * 100));
            const atCap = (rep.currentLoad || 0) >= (rep.capacityCap || 1);
            const isNext = (config.roundRobinCursor || 0) % config.reps.length === idx;

            return (
              <div
                key={rep.id}
                className={`p-5 rounded-2xl bg-[#FAF6EE] border space-y-3 ${
                  isNext && rep.isActive
                    ? "border-[#D97706] ring-2 ring-[#D97706]/20"
                    : "border-[rgba(71,86,87,0.18)]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="font-bold text-sm text-[#1C2527]">{rep.name}</h4>
                      {isNext && rep.isActive && !atCap && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#D97706] text-white">
                          NEXT IN QUEUE
                        </span>
                      )}
                      {atCap && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                          AT CAP (SKIPPED)
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#5A6E71]">
                      {rep.role} • {rep.team}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleRepActive(rep.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                      rep.isActive
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {rep.isActive ? "Online" : "Paused"}
                  </button>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#5A6E71]">
                      Active Load: <strong className="text-[#1C2527]">{rep.currentLoad}</strong> / {rep.capacityCap} leads
                    </span>
                    <span className="font-mono font-bold text-[#1C2527]">{pct}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-white border border-[rgba(71,86,87,0.12)] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        atCap ? "bg-rose-500" : pct > 80 ? "bg-amber-500" : "bg-[#2E7559]"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[rgba(71,86,87,0.1)] gap-3">
                  <div className="flex items-center gap-1 flex-wrap">
                    {(rep.specialties || []).map((sp) => (
                      <span key={sp} className="px-2 py-0.5 rounded bg-white border border-[rgba(71,86,87,0.14)] text-[10px] text-[#5A6E71]">
                        {sp}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[11px] text-[#5A6E71] font-semibold">Cap:</span>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={rep.capacityCap}
                      onChange={(e) => handleUpdateRepCap(rep.id, e.target.value)}
                      className="w-16 px-2 py-1 rounded-lg border border-[rgba(71,86,87,0.25)] bg-white text-xs font-bold text-center"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: Unattended Lead SLA Monitor & Audit Log */}
      {activeTab === "sla" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-[#FAF6EE] rounded-2xl border border-[rgba(71,86,87,0.18)] overflow-hidden">
            <div className="px-5 py-3.5 bg-white border-b border-[rgba(71,86,87,0.12)] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#D97706]" />
                <h3 className="text-sm font-bold text-[#1C2527]">
                  Unattended &quot;New&quot; Leads SLA Monitor ({config.slaMinutes}m limit)
                </h3>
              </div>
              <button
                type="button"
                onClick={handleRunSlaEscalation}
                className="text-xs font-bold text-[#D97706] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                Escalate Breached
              </button>
            </div>

            {slaEvaluations.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#5A6E71]">
                No unattended &quot;New&quot; leads waiting for 1st call.
              </div>
            ) : (
              <div className="divide-y divide-[rgba(71,86,87,0.1)]">
                {slaEvaluations.map((lead) => (
                  <div key={lead.id} className="p-4 flex items-center justify-between gap-3 hover:bg-white/60">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-xs text-[#1C2527]">{lead.fullName}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            lead.isBreached
                              ? "bg-rose-100 text-rose-800 border border-rose-200"
                              : "bg-emerald-100 text-emerald-800 border border-emerald-200"
                          }`}
                        >
                          {lead.isBreached
                            ? `BREACHED (+${lead.breachMinutes}m overdue)`
                            : `${lead.remainingMinutes}m left`}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#5A6E71]">
                        {lead.enquiryCourse} • Assigned to <strong className="text-[#1C2527]">{lead.assignedToUserName}</strong>
                        {lead.slaEscalatedFrom ? ` (Escalated from ${lead.slaEscalatedFrom})` : ""}
                      </p>
                    </div>
                    <Link
                      href={`/leads?search=${encodeURIComponent(lead.fullName)}`}
                      className="crm-btn-secondary !py-1 !px-2.5 text-[11px] shrink-0"
                    >
                      Open Lead
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 bg-white rounded-2xl border border-[rgba(71,86,87,0.18)] overflow-hidden">
            <div className="px-4 py-3 bg-[#0c1316] text-white text-xs font-bold flex items-center justify-between">
              <span>Auto-Routing &amp; Escalation Logs</span>
              <span className="text-[10px] text-amber-400 font-mono">{logs.length} events</span>
            </div>
            <div className="max-h-96 overflow-y-auto divide-y divide-[rgba(71,86,87,0.1)]">
              {logs.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#5A6E71]">
                  Run a routing simulation or SLA check to inspect live audit logs here.
                </div>
              ) : (
                logs.slice(0, 20).map((log) => (
                  <div key={log.id} className="p-3.5 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          log.type === "SLA_ESCALATED"
                            ? "bg-rose-100 text-rose-800"
                            : "bg-emerald-100 text-emerald-800"
                        }`}
                      >
                        {log.type}
                      </span>
                      <span className="text-[10px] text-[#7e939a]">
                        {new Date(log.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                    <div className="font-bold text-[#1C2527]">
                      {log.leadName}: {log.fromRep} -&gt; {log.toRep}
                    </div>
                    <div className="text-[11px] text-[#5A6E71]">{log.reason}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
