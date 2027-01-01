"use client";

import React, { useState, useEffect } from "react";
import {
  TrendingUp,
  Award,
  Target,
  Clock,
  GraduationCap,
  Download,
  RefreshCw,
  Printer,
  Banknote,
  Calendar,
  Filter,
  CheckCircle2,
  AlertTriangle,
  Lightbulb,
  ShieldCheck,
} from "lucide-react";
import { crmApi } from "@/lib/api";
import { PipelineFunnelChart } from "@/components/analytics/PipelineFunnelChart";

const TIME_RANGES = [
  { label: "All Time", value: "all" },
  { label: "Today", value: "today" },
  { label: "This Week", value: "week" },
  { label: "This Month", value: "month" },
  { label: "Current Quarter", value: "quarter" },
  { label: "Year-to-Date (YTD)", value: "ytd" },
];

export default function AnalyticsPage() {
  const [timeRange, setTimeRange] = useState("all");
  const [courseFilter, setCourseFilter] = useState("All Courses");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const fetchAnalytics = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await crmApi.getAnalytics({
        timeRange,
        course: courseFilter !== "All Courses" ? courseFilter : undefined,
      });
      if (!res?.summary) {
        throw new Error("Invalid analytics response from server.");
      }
      setData(res);
    } catch (err) {
      setData(null);
      setLoadError(err?.message || "Failed to load Executive Analytics.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics();
  }, [timeRange, courseFilter]);

  const availableCourses = ["All Courses", ...(data?.availableCourses || [])];

  const handleExportCSV = () => {
    if (!data?.funnel?.length) return;
    const headers = ["Funnel Stage", "Volume Count", "Share %", "Stage Drop-off"];
    const rows = data.funnel.map((f) => [
      `"${f.stage}"`,
      f.count,
      `${f.pct}%`,
      `"${f.drop || "N/A"}"`,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `skillyards-executive-analytics-${timeRange}-${new Date().toISOString().split("T")[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast("Exported Executive MIS report to CSV");
  };

  const handlePrint = () => {
    window.print();
  };

  const summary = data?.summary || {};
  const cohorts = data?.cohorts || [];
  const channels = data?.channels || [];
  const leaderboard = data?.leaderboard || [];
  const insights = data?.aiInsights || [];

  return (
    <div className="space-y-6 pb-20 select-none">
      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#0c1316] text-[#FAF6EE] border border-[#25D366]/40 shadow-2xl flex items-center gap-2.5 text-xs font-semibold animate-fadeIn backdrop-blur-md">
          <CheckCircle2 className="w-4 h-4 text-[#25D366] shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="crm-page-title">Executive Sales Reports & Conversion MIS</h1>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#D97706]/15 border border-[#D97706]/30 text-[#B45309]">
              Live PostgreSQL MIS
            </span>
          </div>
          <p className="crm-page-subtitle">
            Real-time pipeline funnel, tuition collections, source attribution, and team performance from database records
          </p>
        </div>

        {/* Global Action Buttons */}
        <div className="flex items-center gap-2 self-start flex-wrap">
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={!data?.funnel?.length}
            className="crm-btn-secondary !py-2 !px-3 text-xs flex items-center gap-1.5 font-bold shadow-xs cursor-pointer disabled:opacity-50"
            title="Download CSV report"
          >
            <Download className="w-3.5 h-3.5 text-[#D97706]" />
            <span>Export MIS</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="crm-btn-secondary !py-2 !px-3 text-xs flex items-center gap-1.5 font-bold shadow-xs cursor-pointer"
            title="Print executive summary"
          >
            <Printer className="w-3.5 h-3.5 text-[#5A6E71]" />
            <span className="hidden sm:inline">Print Report</span>
          </button>

          <button
            type="button"
            onClick={fetchAnalytics}
            className="crm-btn-primary shadow-md !py-2 !px-3.5 text-xs flex items-center gap-1.5 font-bold cursor-pointer"
            title="Refresh metrics"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Filter Controls Bar (Date Range + Course Filter) */}
      <div className="p-4 rounded-2xl bg-white border border-[rgba(71,86,87,0.18)] shadow-xs flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
          <Calendar className="w-4 h-4 text-[#D97706] shrink-0 mr-1 hidden sm:block" />
          {TIME_RANGES.map((r) => (
            <button
              key={r.value}
              type="button"
              onClick={() => setTimeRange(r.value)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
                timeRange === r.value
                  ? "bg-[#0c1316] text-white shadow-xs"
                  : "bg-[#FAF6EE] text-[#5A6E71] hover:text-[#1C2527] border border-[rgba(71,86,87,0.15)]"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto justify-end">
          <Filter className="w-3.5 h-3.5 text-[#5A6E71] shrink-0" />
          <select
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            className="crm-select !py-1.5 !px-3 text-xs bg-[#FAF6EE] font-semibold text-[#1C2527] w-full md:w-64"
          >
            {availableCourses.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loadError ? (
        <div className="p-10 rounded-2xl bg-white border border-[#9c3930]/30 shadow-xs text-center space-y-3 max-w-lg mx-auto">
          <div className="w-10 h-10 rounded-xl bg-[#9c3930]/10 text-[#9c3930] flex items-center justify-center mx-auto">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-bold text-[#9c3930]">Unable to load Executive Analytics</h3>
          <p className="text-xs text-[#5A6E71]">{loadError}</p>
          <button
            type="button"
            onClick={fetchAnalytics}
            className="crm-btn-primary !py-2 !px-4 text-xs"
          >
            Retry
          </button>
        </div>
      ) : loading && !data ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="h-32 rounded-2xl bg-white/70 border border-[rgba(71,86,87,0.14)] animate-pulse"
            />
          ))}
        </div>
      ) : (
        <>
          {/* SECTION 1: EXECUTIVE KPI RIBBON SCORECARDS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {/* Metric 1: Tuition Collected vs Gross */}
            <div className="crm-metric-card p-4 rounded-2xl bg-[#FAF6EE] border border-[rgba(71,86,87,0.18)] shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#5A6E71] uppercase tracking-wider">
                  Tuition Collected
                </span>
                <div className="w-7 h-7 rounded-lg bg-[#D97706]/15 border border-[#D97706]/30 flex items-center justify-center text-[#D97706]">
                  <Banknote className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="mt-2">
                <span className="text-xl font-black text-[#1C2527] block font-mono">
                  {summary.collectedRevenue || "₹0"}
                </span>
                <span className="text-[11px] font-semibold text-[#5A6E71]">
                  Gross Tuition: {summary.grossTuition || "₹0"}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-[rgba(71,86,87,0.15)] mt-2 overflow-hidden">
                <div
                  className="h-full bg-[#D97706] rounded-full"
                  style={{ width: `${Math.min(100, summary.pctAchieved || 0)}%` }}
                />
              </div>
              <span className="text-[10px] text-[#2E7559] font-bold mt-1.5 block">
                {summary.pctAchieved ?? 0}% Collected
              </span>
            </div>

            {/* Metric 2: Admissions & Leads */}
            <div className="crm-metric-card p-4 rounded-2xl bg-[#FAF6EE] border border-[rgba(71,86,87,0.18)] shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#5A6E71] uppercase tracking-wider">
                  Admissions Yield
                </span>
                <div className="w-7 h-7 rounded-lg bg-[#10b981]/15 border border-[#10b981]/30 flex items-center justify-center text-[#10b981]">
                  <TrendingUp className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="mt-2">
                <span className="text-xl font-black text-[#1C2527] block font-mono">
                  {summary.enrolledCount ?? 0}
                </span>
                <span className="text-[11px] font-semibold text-[#2E7559]">
                  Enrolled Students
                </span>
              </div>
              <p className="text-[10px] text-[#5A6E71] mt-2">
                {summary.totalLeadsCount ?? 0} Leads • Conv: {summary.conversionRate || "N/A"}
              </p>
            </div>

            {/* Metric 3: Blended CAC / Activity */}
            <div className="crm-metric-card p-4 rounded-2xl bg-[#FAF6EE] border border-[rgba(71,86,87,0.18)] shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#5A6E71] uppercase tracking-wider">
                  Blended CAC
                </span>
                <div className="w-7 h-7 rounded-lg bg-[#2E7559]/15 border border-[#2E7559]/30 flex items-center justify-center text-[#1e5842]">
                  <Target className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="mt-2">
                <span className="text-xl font-black text-[#1C2527] block font-mono">
                  {summary.blendedCAC || "—"}
                </span>
                <span className="text-[11px] font-semibold text-[#5A6E71]">
                  Campaign Spend / Admission
                </span>
              </div>
              <p className="text-[10px] text-[#7e939a] mt-2">
                {summary.counsellingCount ?? 0} Counselling • {summary.totalDialsCount ?? 0} Dials
              </p>
            </div>

            {/* Metric 4: Turnaround Velocity */}
            <div className="crm-metric-card p-4 rounded-2xl bg-[#FAF6EE] border border-[rgba(71,86,87,0.18)] shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#5A6E71] uppercase tracking-wider">
                  Conversion Cycle
                </span>
                <div className="w-7 h-7 rounded-lg bg-[#B07238]/15 border border-[#B07238]/30 flex items-center justify-center text-[#B07238]">
                  <Clock className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="mt-2">
                <span className="text-xl font-black text-[#1C2527] block font-mono">
                  {summary.turnaroundDays !== null && summary.turnaroundDays !== undefined
                    ? `${summary.turnaroundDays} Days`
                    : "—"}
                </span>
                <span className="text-[11px] font-semibold text-[#5A6E71]">
                  Avg Lead Creation ➔ Converted
                </span>
              </div>
              <p className="text-[10px] text-[#7e939a] mt-2">
                Calculated from converted lead timestamps
              </p>
            </div>

            {/* Metric 5: Fee Realization */}
            <div className="crm-metric-card p-4 rounded-2xl bg-[#FAF6EE] border border-[rgba(71,86,87,0.18)] shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#5A6E71] uppercase tracking-wider">
                  Fee Realization
                </span>
                <div className="w-7 h-7 rounded-lg bg-[#0c1316] text-[#D97706] flex items-center justify-center">
                  <ShieldCheck className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="mt-2">
                <span className="text-xl font-black text-[#1C2527] block font-mono">
                  {summary.feeCollectedPct ?? 0}%
                </span>
                <span className="text-[11px] font-semibold text-[#5A6E71]">
                  Collected vs {summary.balanceDuePct ?? 0}% Balance Due
                </span>
              </div>
              <p className="text-[10px] text-[#B07238] font-bold mt-2">
                Pending: {summary.outstandingBalance || "₹0"}
              </p>
            </div>
          </div>

          {/* SECTION 2: MULTI-STAGE ADMISSIONS FUNNEL */}
          <div id="funnel" className="scroll-mt-20">
            <PipelineFunnelChart
              stages={data?.funnel || []}
              title="Full Multi-Stage Admissions Funnel (Conversion Drop-off Chart)"
              subtitle="Live database counts across leads, counselling sessions, and confirmed student enrollments"
            />
          </div>

          {/* SECTION 3: COUNSELLOR LEADERBOARD & INSIGHTS */}
          <div id="leaderboard" className="grid grid-cols-1 lg:grid-cols-12 gap-6 scroll-mt-20">
            <div className="lg:col-span-7 p-5 rounded-2xl bg-white border border-[rgba(71,86,87,0.18)] shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[rgba(71,86,87,0.12)]">
                <div className="flex items-center gap-2">
                  <Award className="w-4 h-4 text-[#D97706]" />
                  <h3 className="text-sm font-bold text-[#1C2527]">
                    Admissions Counsellor & Rep Leaderboard
                  </h3>
                </div>
                <span className="text-xs text-[#5A6E71] font-semibold">Live DB Activity</span>
              </div>

              {leaderboard.length === 0 ? (
                <p className="text-xs text-[#5A6E71] py-8 text-center">
                  No rep enrollments, counselling sessions, or call logs recorded for this period.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {leaderboard.map((rep, idx) => (
                    <div
                      key={rep.id}
                      className="p-3.5 rounded-xl bg-[#FAF6EE] border border-[rgba(71,86,87,0.14)] hover:border-[#D97706]/40 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs"
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-mono font-black text-sm text-[#5A6E71] w-4 text-center">
                          #{idx + 1}
                        </span>
                        <div
                          className={`w-9 h-9 rounded-xl bg-gradient-to-br ${rep.avatarColor} text-white flex items-center justify-center font-bold text-xs shadow-xs`}
                        >
                          {rep.avatar}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="font-bold text-xs text-[#1C2527]">{rep.name}</h4>
                            <span className="px-2 py-0.2 rounded-full text-[9px] font-bold bg-[#D97706]/15 text-[#B45309] border border-[#D97706]/30">
                              {rep.badge}
                            </span>
                          </div>
                          <span className="text-[11px] text-[#5A6E71] capitalize">{rep.role}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 text-xs font-mono justify-between sm:justify-end">
                        <div className="text-center sm:text-right">
                          <span className="text-[10px] text-[#7e939a] block font-sans">Enrolled</span>
                          <span className="font-bold text-[#1C2527]">{rep.enrollments}</span>
                        </div>
                        <div className="text-center sm:text-right">
                          <span className="text-[10px] text-[#7e939a] block font-sans">Sessions</span>
                          <span className="font-bold text-[#5A6E71]">{rep.counselling}</span>
                        </div>
                        <div className="text-center sm:text-right">
                          <span className="text-[10px] text-[#7e939a] block font-sans">Dials</span>
                          <span className="font-bold text-[#5A6E71]">{rep.dials}</span>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] text-[#7e939a] block font-sans">Collected</span>
                          <span className="font-bold text-[#10b981]">{rep.revenueGenerated}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 p-5 rounded-2xl bg-[#0c1316] text-white border border-white/10 shadow-lg flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between pb-3 border-b border-white/10">
                  <div className="flex items-center gap-2">
                    <Lightbulb className="w-4 h-4 text-[#D97706]" />
                    <h3 className="text-sm font-bold text-white">Executive Data Summary</h3>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-bold border border-emerald-500/30">
                    PostgreSQL
                  </span>
                </div>

                <div className="space-y-3">
                  {insights.map((insight, i) => (
                    <div key={i} className="flex items-start gap-2.5 text-xs text-[#FAF6EE] leading-relaxed">
                      <span className="w-5 h-5 rounded-full bg-[#D97706]/20 text-[#D97706] flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">
                        {i + 1}
                      </span>
                      <p>{insight}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-white/10 text-[11px] text-[#7e939a] flex items-center justify-between">
                <span>Aggregated directly from Neon PostgreSQL</span>
                <span className="text-emerald-400 font-mono font-bold">Live</span>
              </div>
            </div>
          </div>

          {/* SECTION 4: LEAD SOURCE ATTRIBUTION */}
          <div className="p-5 rounded-2xl bg-white border border-[rgba(71,86,87,0.18)] shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[rgba(71,86,87,0.12)]">
              <div>
                <h3 className="text-sm font-bold text-[#1C2527] flex items-center gap-2">
                  <Target className="w-4 h-4 text-[#D97706]" />
                  <span>Lead Source Attribution</span>
                </h3>
                <p className="text-xs text-[#5A6E71]">
                  Live lead intake and conversion counts grouped by source
                </p>
              </div>
            </div>

            {channels.length === 0 ? (
              <p className="text-xs text-[#5A6E71] py-6 text-center">
                No lead source records found for the selected filter.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-[rgba(71,86,87,0.15)] text-[#5A6E71] font-bold uppercase text-[10px] tracking-wider">
                      <th className="pb-2.5">Lead Source</th>
                      <th className="pb-2.5">Leads Captured</th>
                      <th className="pb-2.5">Ad Spend</th>
                      <th className="pb-2.5">Admissions</th>
                      <th className="pb-2.5">CPA</th>
                      <th className="pb-2.5">Conv. Rate</th>
                      <th className="pb-2.5 text-right">ROAS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[rgba(71,86,87,0.08)]">
                    {channels.map((ch, idx) => (
                      <tr key={idx} className="hover:bg-[#FAF6EE] transition-colors">
                        <td className="py-3 font-bold text-[#1C2527] flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-[#D97706]" />
                          <span>{ch.name}</span>
                        </td>
                        <td className="py-3 font-mono font-semibold text-[#1C2527]">{ch.leads}</td>
                        <td className="py-3 font-mono text-[#5A6E71]">{ch.spend}</td>
                        <td className="py-3 font-mono font-bold text-[#10b981]">{ch.admissions}</td>
                        <td className="py-3 font-mono font-bold text-[#D97706]">{ch.cpa}</td>
                        <td className="py-3 font-mono text-[#5A6E71]">{ch.conversionRate}</td>
                        <td className="py-3 font-mono font-bold text-right text-[#5A6E71]">
                          {ch.roas}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* SECTION 5: ACADEMIC BATCH ENROLLMENT */}
          <div className="p-5 rounded-2xl bg-white border border-[rgba(71,86,87,0.18)] shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[rgba(71,86,87,0.12)]">
              <div>
                <h3 className="text-sm font-bold text-[#1C2527] flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-[#D97706]" />
                  <span>Academic Batches & Enrolled Strength</span>
                </h3>
                <p className="text-xs text-[#5A6E71]">
                  Live student enrollments and tuition value per academic batch
                </p>
              </div>
            </div>

            {cohorts.length === 0 ? (
              <p className="text-xs text-[#5A6E71] py-6 text-center">
                No batches match the selected filter.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {cohorts.map((co) => (
                  <div
                    key={co.id || co.name}
                    className="p-4 rounded-xl bg-[#FAF6EE] border border-[rgba(71,86,87,0.15)] space-y-2.5 shadow-2xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white text-[#5A6E71] border border-[rgba(71,86,87,0.12)] capitalize">
                        {co.status}
                      </span>
                      <span className="font-mono font-bold text-xs text-[#10b981]">
                        {co.enrolled} Students
                      </span>
                    </div>

                    <h4 className="font-bold text-xs text-[#1C2527] leading-snug line-clamp-1">
                      {co.name}
                    </h4>
                    <p className="text-[11px] text-[#5A6E71] line-clamp-1">{co.courseName}</p>

                    <div className="flex items-baseline justify-between text-xs font-mono pt-1 border-t border-[rgba(71,86,87,0.1)]">
                      <span className="text-[#5A6E71]">Gross Fee</span>
                      <span className="font-bold text-[#D97706]">{co.revenue}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
