"use client";

import React, { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Search,
  Loader2,
  Phone,
  Mail,
  RefreshCw,
  ArrowUpRight,
  Download,
  Upload,
  Check,
  X,
  Users,
  UserCheck,
  MessageSquare,
  Sparkles,
  CheckCircle2,
  Filter,
  Workflow,
  Target,
} from "lucide-react";
import { crmApi } from "@/lib/api";
import { getStatusBadgeClass, formatStatusLabel } from "@/lib/status";
import { useAuth } from "@/context/AuthContext";
import CsvImportModal from "@/components/common/CsvImportModal";
const STATUS_TABS = [
  { label: "All Leads", value: "" },
  { label: "New", value: "new" },
  { label: "Contacted", value: "contacted" },
  { label: "Follow-up", value: "follow_up" },
  { label: "Counselling", value: "counselling_scheduled" },
  { label: "Qualified", value: "qualified" },
  { label: "Converted", value: "converted" },
  { label: "Lost", value: "lost" },
];

const ALL_STATUSES = [
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "follow_up", label: "Follow-up" },
  { value: "counselling_scheduled", label: "Counselling Scheduled" },
  { value: "counselled", label: "Counselled" },
  { value: "qualified", label: "Qualified" },
  { value: "cold", label: "Cold" },
  { value: "lost", label: "Lost" },
];

export default function LeadsDirectoryPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { permissions } = useAuth();
  const [leads, setLeads] = useState([]);
  const [statusFilter, setStatusFilter] = useState(() => searchParams.get("status") || "");
  const [search, setSearch] = useState(() => searchParams.get("search") || "");
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);

  // Multi-Select State
  const [selectedIds, setSelectedIds] = useState([]);

  // Modals State
  const [isBulkStatusModalOpen, setIsBulkStatusModalOpen] = useState(false);
  const [targetStatus, setTargetStatus] = useState("follow_up");
  const [statusNote, setStatusNote] = useState("");
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  const [isBulkAssignModalOpen, setIsBulkAssignModalOpen] = useState(false);
  const [targetAssigneeId, setTargetAssigneeId] = useState("");
  const [staffMembers, setStaffMembers] = useState([]);
  const [isUpdatingAssign, setIsUpdatingAssign] = useState(false);

  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  // Toast feedback state
  const [toast, setToast] = useState(null);

  const showToast = (message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const [loadError, setLoadError] = useState(false);
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const fetchLeads = () => setRefresh(n => n + 1);
  useEffect(() => {
    setSearch(searchParams.get("search") || "");
    setStatusFilter(searchParams.get("status") || "");
    setPage(1);
  }, [searchParams]);
  useEffect(() => {
    if (permissions.isManager) crmApi.getStaff().then(setStaffMembers).catch(() => setStaffMembers([]));
  }, [permissions.isManager]);
  useEffect(() => {
    let active = true;
    setSelectedIds([]);
    setIsBulkStatusModalOpen(false);
    setIsBulkAssignModalOpen(false);
    setLeads([]);
    setTotal(0);
    setLoading(true);
    setLoadError(false);
    const timer = setTimeout(async () => {
      try {
        const result = await crmApi.getLeads({ search, status: statusFilter, limit: 50, page });
        if (!active) return;
        setTotal(result.pagination.total);
        setLeads(result.items);
      } catch {
        if (active) setLoadError(true);
      } finally {
        if (active) setLoading(false);
      }
    }, 200);
    return () => { active = false; clearTimeout(timer); };
  }, [search, statusFilter, page, refresh]);

  const handleSearchSubmit = e => {
    e.preventDefault();
    setPage(1);
    fetchLeads();
  };

  // Multi-Select helpers
  const isAllSelected = leads.length > 0 && leads.every(l => selectedIds.includes(l.id));
  const isSomeSelected = selectedIds.length > 0 && selectedIds.length < leads.length;

  const toggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(leads.map((l) => l.id));
    }
  };

  const toggleSelectOne = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const clearSelection = () => {
    setSelectedIds([]);
  };

  // Selected lead objects
  const selectedLeads = useMemo(() => {
    return leads.filter((l) => selectedIds.includes(l.id));
  }, [leads, selectedIds]);

  async function applyBulk(event, action) {
    event.preventDefault();
    if (!selectedLeads.length || selectedLeads.length !== selectedIds.length) return;
    const setBusy = action === "status" ? setIsUpdatingStatus : setIsUpdatingAssign;
    setBusy(true);
    try {
      const result = await crmApi.bulkUpdateLeads({
        action, leadIds: selectedLeads.map(lead => lead.id),
        ...(action === "status" ? { status: targetStatus, reason: statusNote }
          : { assignedToUserId: targetAssigneeId }),
      });
      showToast(`Updated ${result.updatedCount} leads`);
      setStatusNote("");
      setSelectedIds([]);
      fetchLeads();
    } catch (err) {
      alert(err.message || "Bulk change failed.");
    } finally {
      setBusy(false);
    }
  }

  // Export CSV (Whole list or Selected)
  const handleExportCSV = async (onlySelected = false) => {
    const exportData = onlySelected ? selectedLeads : [];
    if (!onlySelected) {
      try {
        for (let current = 1; ; current++) {
          const result = await crmApi.getLeads({ search, status: statusFilter, page: current, limit: 100 });
          if (result.pagination.total !== total) throw new Error("Results changed");
          exportData.push(...result.items);
          if (current >= result.pagination.totalPages) break;
          if (!result.items.length) throw new Error("Missing page");
        }
        if (new Set(exportData.map(l => l.id)).size !== total) throw new Error("Incomplete export");
      } catch {
        alert("Export interrupted or results changed. Refresh and retry.");
        return;
      }
    }
    if (!exportData.length) {
      alert("No leads to export");
      return;
    }
    const headers = ["ID", "Full Name", "Phone", "Email", "Status", "Assigned Rep", "Course", "Created At"];
    const cell = value => {
      const text = String(value ?? "").replace(/"/g, '""');
      return `"${/^\s*[=+@-]/.test(text) ? "'" : ""}${text}"`;
    };
    const rows = exportData.map(l => [
      l.id, l.fullName, l.normalizedPhone, l.normalizedEmail, formatStatusLabel(l.status),
      l.assignedToUserName, l.enquiryCourse, l.createdAt,
    ].map(cell));
    const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    const filenamePrefix = onlySelected ? `skillyards-selected-${exportData.length}-leads` : "skillyards-filtered-leads";
    link.setAttribute("download", `${filenamePrefix}-${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast(`Exported ${exportData.length} prospects to CSV`);
  };

  return (
    <div className="space-y-6 pb-20">
      {/* Toast Notification Banner */}
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#0c1316] text-[#FAF6EE] border border-[#25D366]/40 shadow-2xl flex items-center gap-2.5 text-xs font-semibold animate-fadeIn backdrop-blur-md">
          <CheckCircle2 className="w-4 h-4 text-[#25D366] shrink-0" />
          <span>{toast.message}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-[#1C2527] tracking-tight">Leads Pipeline</h1>
          <p className="text-xs text-[#5A6E71] mt-0.5">
            Showing {leads.length} of {total} registered prospects
            {selectedIds.length > 0 && (
              <span className="font-bold text-[#128C7E] ml-2">
                • {selectedIds.length} currently selected
              </span>
            )}
          </p>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 self-start sm:self-auto flex-wrap">
          {selectedIds.length > 0 && (
            <button
              onClick={() => handleExportCSV(true)}
              className="crm-btn-secondary !bg-[#D97706]/10 !text-[#92400E] !border-[#D97706]/30 shadow-xs !py-1.5 !px-3 text-xs flex items-center gap-1.5 cursor-pointer"
              title="Download CSV of selected leads"
            >
              <Download className="w-3.5 h-3.5 text-[#D97706]" />
              <span>Export Selected ({selectedIds.length})</span>
            </button>
          )}

          {permissions.isManager && <button
            onClick={() => setIsImportModalOpen(true)}
            className="crm-btn-secondary shadow-xs !py-1.5 !px-3 text-xs flex items-center gap-1.5 font-semibold"
            title="Bulk import leads from a CSV spreadsheet"
          >
            <Upload className="w-3.5 h-3.5 text-[#2E7559]" />
            <span>Import CSV</span>
          </button>}

          <button
            disabled={loading || !total} onClick={() => handleExportCSV(false)}
            className="crm-btn-secondary shadow-xs !py-1.5 !px-3 text-xs flex items-center gap-1.5"
            title="Download CSV of current leads"
          >
            <Download className="w-3.5 h-3.5 text-[#D97706]" />
            <span>Export Filtered CSV</span>
          </button>

          <button
            onClick={fetchLeads}
            className="crm-btn-secondary shadow-xs !py-1.5 !px-3 text-xs flex items-center gap-1.5"
            title="Refresh leads"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Status Filter Tabs */}
      <div className="crm-tab-bar -mx-3.5 px-3.5 sm:mx-0 sm:px-0 scrollbar-none flex-nowrap">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.value}
            onClick={() => {
              setStatusFilter(tab.value);
              router.replace(tab.value ? `/leads?status=${tab.value}` : "/leads", {
                scroll: false,
              });
            }}
            className={statusFilter === tab.value ? "crm-tab-active" : "crm-tab-inactive"}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search Bar & Quick Bulk Status Counter */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <form onSubmit={handleSearchSubmit} className="flex gap-2 max-w-md w-full">
          <div className="relative flex-1">
            <input
              type="text"
              value={search}
              onChange={(e) => { setPage(1); setSearch(e.target.value); }}
              placeholder="Search by name, phone or email..."
              className="crm-input pr-9 pl-3.5 bg-white"
            />
            <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-[#7e939a] pointer-events-none" />
          </div>
          <button type="submit" className="crm-btn-primary shadow-xs">
            Search
          </button>
        </form>

        {/* Quick Selection Stats */}
        {selectedIds.length > 0 && (
          <div className="flex items-center gap-2 self-start sm:self-center">
            <span className="text-xs font-semibold text-[#5A6E71]">
              {selectedIds.length} of {leads.length} selected
            </span>
            <button
              type="button"
              onClick={clearSelection}
              className="text-xs font-bold text-[#D97706] hover:underline cursor-pointer"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {/* Leads Table with Checkboxes */}
      <div className="crm-table-box">
        {loading ? (
          <div className="py-20 flex items-center justify-center text-[#7e939a] gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-[#D97706]" />
            <span className="text-xs">Fetching leads...</span>
          </div>
        ) : loadError ? <p role="alert" className="p-6">Unable to load leads. Refresh to retry.</p> : leads.length === 0 ? (
          <div className="py-20 text-center space-y-3 max-w-sm mx-auto">
            <div className="w-12 h-12 rounded-2xl bg-[#D97706]/12 border border-[#D97706]/25 text-[#D97706] flex items-center justify-center mx-auto shadow-xs">
              <Search className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-[#1C2527]">No Prospects Found</h3>
            <p className="text-xs text-[#5A6E71]">No leads match your current search or filter criteria.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="crm-table w-full min-w-[960px]">
              <thead className="crm-thead">
                <tr>
                  {/* Select All Checkbox */}
                  <th className="crm-th w-12 !px-3 text-center">
                    <input
                      type="checkbox"
                      checked={isAllSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = isSomeSelected;
                      }}
                      onChange={toggleSelectAll}
                      title={isAllSelected ? "Deselect all" : "Select all in view"}
                      className="w-4 h-4 rounded border-[rgba(71,86,87,0.3)] text-[#D97706] focus:ring-[#D97706] cursor-pointer"
                    />
                  </th>
                  <th className="crm-th min-w-[220px]">Lead Details</th>
                  <th className="crm-th min-w-[150px]">Phone</th>
                  <th className="crm-th min-w-[190px]">Email</th>
                  <th className="crm-th min-w-[165px]">Lifecycle Status</th>
                  <th className="crm-th min-w-[150px]">Assigned Rep</th>
                  <th className="crm-th min-w-[125px]">Registered At</th>
                  <th className="crm-th min-w-[95px] text-right">Action</th>
                </tr>
              </thead>
              <tbody className="crm-tbody">
                {leads.map((lead) => {
                  const leadName = lead.fullName || lead.name || "Unnamed";
                  const initial = leadName.charAt(0).toUpperCase();
                  const isSelected = selectedIds.includes(lead.id);

                  return (
                    <tr
                      key={lead.id}
                      onClick={() => toggleSelectOne(lead.id)}
                      className={`crm-tr group cursor-pointer transition-colors ${
                        isSelected
                          ? "!bg-[#D97706]/10 border-l-4 !border-l-[#D97706]"
                          : "hover:bg-[#FAF6EE]"
                      }`}
                    >
                      {/* Row Checkbox */}
                      <td
                        className="crm-td w-12 !px-3 text-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectOne(lead.id)}
                          className="w-4 h-4 rounded border-[rgba(71,86,87,0.3)] text-[#D97706] focus:ring-[#D97706] cursor-pointer"
                        />
                      </td>

                      <td className="crm-td">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-9 h-9 rounded-full font-bold text-xs sm:text-sm flex items-center justify-center shrink-0 border transition-all ${
                              isSelected
                                ? "bg-[#D97706] text-white border-[#D97706]"
                                : "bg-[#D97706]/15 border-[#D97706]/25 text-[#92400E]"
                            }`}
                          >
                            {isSelected ? <Check className="w-4 h-4" /> : initial}
                          </div>
                          <div className="min-w-0">
                            <Link
                              href={`/leads/${lead.id}`}
                              onClick={(e) => e.stopPropagation()}
                              className="crm-lead-link font-bold text-xs sm:text-sm lg:text-[14.5px] flex items-center gap-1.5"
                            >
                              <span className="truncate">{leadName}</span>
                              <ArrowUpRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity text-[#D97706] shrink-0" />
                            </Link>
                            <div className="text-[11px] sm:text-xs text-[#7E9396] font-mono mt-0.5">
                              ID: #{lead.id?.slice(0, 8) || "N/A"}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="crm-td">
                        <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#1C2527] whitespace-nowrap">
                          <Phone className="w-3.5 h-3.5 text-[#5A6E71] shrink-0" />
                          <span>{lead.normalizedPhone || lead.phone || "-"}</span>
                        </div>
                      </td>

                      <td className="crm-td">
                        <div className="flex items-center gap-1.5 text-xs sm:text-sm text-[#425559] truncate max-w-[210px]" title={lead.normalizedEmail || lead.email}>
                          <Mail className="w-3.5 h-3.5 text-[#7E9396] shrink-0" />
                          <span className="truncate">{lead.normalizedEmail || lead.email || "-"}</span>
                        </div>
                      </td>

                      <td className="crm-td">
                        <div className="flex flex-col gap-1 items-start">
                          <span className={`${getStatusBadgeClass(lead.status)} text-xs sm:text-[12.5px] font-semibold py-0.5 px-2.5`}>
                            {formatStatusLabel(lead.status)}
                          </span>
                        </div>
                      </td>

                      <td className="crm-td">
                        {lead.assignedToUserName ? (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAF6EE] border border-[rgba(71,86,87,0.18)] text-xs sm:text-sm text-[#2E3E41] font-medium whitespace-nowrap">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#D97706] shrink-0" />
                            <span>{lead.assignedToUserName}</span>
                          </div>
                        ) : (
                          <span className="text-[#889C9E] italic text-xs sm:text-sm">Unassigned</span>
                        )}
                      </td>

                      <td className="crm-td text-xs sm:text-sm text-[#5A6E71] whitespace-nowrap">
                        {new Date(lead.createdAt).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </td>

                      <td className="crm-td text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            href={`/leads/${lead.id}`}
                            className="crm-btn-secondary !py-1 !px-2.5 text-[11px]"
                          >
                            <span>View</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {total > 50 && <div className="flex items-center justify-end gap-4 text-sm">
        <button className="crm-btn-secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
        Page {page} of {Math.ceil(total / 50)}
        <button className="crm-btn-secondary" disabled={page * 50 >= total} onClick={() => setPage(page + 1)}>Next</button>
      </div>}

      {/* Floating / Sticky Bottom Bulk Actions Dock */}
      {selectedIds.length > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-[#0c1316] text-[#FAF6EE] border border-[rgba(98,146,158,0.35)] shadow-2xl rounded-2xl px-4 sm:px-6 py-3 flex items-center gap-3 sm:gap-4 animate-slideUp backdrop-blur-md max-w-[95vw] overflow-x-auto">
          {/* Selected Count Pill */}
          <div className="flex items-center gap-2 pr-3 border-r border-white/15 shrink-0">
            <span className="w-6 h-6 rounded-lg bg-[#D97706] text-white font-bold text-xs flex items-center justify-center">
              {selectedIds.length}
            </span>
            <span className="text-xs font-semibold whitespace-nowrap hidden sm:inline">
              Selected
            </span>
          </div>

          {/* Quick Action Buttons */}
          <div className="flex items-center gap-2 shrink-0">
            {permissions.isManager && (
            <button
              type="button"
              onClick={() => setIsBulkStatusModalOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white flex items-center gap-1.5 transition-all cursor-pointer border border-white/10"
              title="Change status for all selected leads"
            >
              <RefreshCw className="w-3.5 h-3.5 text-cyan-300" />
              <span>Change Status</span>
            </button>)}

            {/* Bulk Assign Button (Manager / Admin Only) */}
            {permissions?.canBulkReassign && (
              <button
                type="button"
                onClick={() => setIsBulkAssignModalOpen(true)}
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white flex items-center gap-1.5 transition-all cursor-pointer border border-white/10"
                title="Assign representative to selected leads"
              >
                <UserCheck className="w-3.5 h-3.5 text-[#B07238]" />
                <span>Assign Rep</span>
              </button>
            )}

            {/* Export Selected Button */}
            <button
              type="button"
              onClick={() => handleExportCSV(true)}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white flex items-center gap-1.5 transition-all cursor-pointer border border-white/10 hidden md:flex"
              title="Export selected leads to CSV"
            >
              <Download className="w-3.5 h-3.5 text-slate-300" />
              <span>Export CSV</span>
            </button>

            {/* Clear Selection Button */}
            <button
              type="button"
              onClick={clearSelection}
              className="p-1.5 rounded-xl hover:bg-white/15 text-white/60 hover:text-white transition-all cursor-pointer ml-1"
              title="Deselect all"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Bulk Status Update Modal */}
      {isBulkStatusModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-[#FAF6EE] border border-[rgba(71,86,87,0.25)] rounded-2xl shadow-2xl max-w-md w-full overflow-hidden animate-scaleUp">
            {/* Header */}
            <div className="px-5 py-4 bg-[#0c1316] text-[#FAF6EE] border-b border-[rgba(98,146,158,0.2)] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[rgba(98,146,158,0.2)] flex items-center justify-center text-cyan-300">
                  <RefreshCw className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-white">Change Status in Bulk</h3>
                  <p className="text-[11px] text-[#7e939a]">
                    Applying new status to {selectedIds.length} selected leads
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsBulkStatusModalOpen(false)}
                className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/10 text-white/70 hover:text-white flex items-center justify-center transition-all cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <form onSubmit={e => applyBulk(e, "status")} className="p-5 space-y-4">
              <div>
                <label className="crm-label font-bold text-[#1C2527]">Target Status</label>
                <select
                  value={targetStatus}
                  onChange={(e) => setTargetStatus(e.target.value)}
                  className="crm-select bg-white"
                >
                  {ALL_STATUSES.map((st) => (
                    <option key={st.value} value={st.value}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="crm-label font-bold text-[#1C2527]">
                  Reason / Audit Log Note (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Telecalling sprint follow-up batch..."
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  className="crm-input bg-white"
                />
              </div>

              {/* Actions */}
              <div className="pt-3 flex items-center justify-end gap-2 border-t border-[rgba(71,86,87,0.15)]">
                <button
                  type="button"
                  onClick={() => setIsBulkStatusModalOpen(false)}
                  className="crm-btn-secondary !py-1.5 !px-3 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUpdatingStatus}
                  className="crm-btn-primary !py-1.5 !px-4 text-xs shadow-md"
                >
                  {isUpdatingStatus ? "Applying..." : `Update ${selectedIds.length} Leads`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Assign Counsellor Modal */}
      {isBulkAssignModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-[#FAF6EE] border border-[rgba(71,86,87,0.25)] rounded-2xl shadow-2xl max-w-md w-full overflow-hidden animate-scaleUp">
            {/* Header */}
            <div className="px-5 py-4 bg-[#0c1316] text-[#FAF6EE] border-b border-[rgba(98,146,158,0.2)] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[rgba(176,114,56,0.2)] flex items-center justify-center text-[#B07238]">
                  <UserCheck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-white">Reassign Leads in Bulk</h3>
                  <p className="text-[11px] text-[#7e939a]">
                    Assigning {selectedIds.length} selected leads to a team member
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsBulkAssignModalOpen(false)}
                className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/10 text-white/70 hover:text-white flex items-center justify-center transition-all cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <form onSubmit={e => applyBulk(e, "assign")} className="p-5 space-y-4">
              <div>
                <label className="crm-label font-bold text-[#1C2527]">Assign To</label>
                <select
                  required value={targetAssigneeId}
                  onChange={(e) => setTargetAssigneeId(e.target.value)}
                  className="crm-select bg-white font-semibold"
                >
                  <option value="">Select a representative</option>
                  <optgroup label="Direct Sales Representatives">
                    {staffMembers.map((staff) => (
                      <option key={staff.id} value={staff.id}>
                        {staff.name} — {staff.role}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              <div className="p-3 rounded-xl bg-white border border-[rgba(71,86,87,0.14)] text-xs text-[#5A6E71] space-y-1">
                <span className="font-bold text-[#1C2527] block">Reassignment</span>
                <p className="text-[11px]">
                  Only eligible team members with remaining capacity can receive leads.
                </p>
              </div>

              {/* Actions */}
              <div className="pt-3 flex items-center justify-end gap-2 border-t border-[rgba(71,86,87,0.15)]">
                <button
                  type="button"
                  onClick={() => setIsBulkAssignModalOpen(false)}
                  className="crm-btn-secondary !py-1.5 !px-3 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUpdatingAssign}
                  className="crm-btn-primary !py-1.5 !px-4 text-xs shadow-md"
                >
                  {isUpdatingAssign ? "Assigning..." : `Reassign ${selectedIds.length} Leads`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk CSV Lead Import Modal */}
      <CsvImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        title="Import Leads via CSV"
        subtitle="Upload leads spreadsheet or paste CSV rows directly into Leads Pipeline"
        sampleFilename="skillyards_leads_sample.csv"
        existingPhones={leads.map((l) => l.normalizedPhone).filter(Boolean)}
        fields={[
          { key: "fullName", label: "Full Name", required: true, aliases: ["name", "studentname", "leadname"] },
          { key: "phone", label: "Phone", required: true, aliases: ["mobile", "phonenumber", "contact", "normalizedphone", "whatsapp"] },
          { key: "email", label: "Email", required: false, aliases: ["emailid", "normalizedemail", "mail"] },
          { key: "enquiryCourse", label: "Course", required: false, aliases: ["course", "courseinterest", "program"] },
          { key: "status", label: "Status", required: false, aliases: ["stage", "leadstatus"], defaultValue: "new" },
          { key: "assignedToUserName", label: "Assignee", required: false, aliases: ["counselor", "telecaller", "owner"] },
        ]}
        sampleRows={[
          ["Rohan Verma", "+91 98123 45678", "rohan.v@example.com", "Full Stack Web Development (MERN)", "new", "Priya Patel"],
          ["Meera Krishnan", "+91 98234 56789", "meera.k@example.com", "Data Science & AI", "contacted", "Rahul Sharma"],
        ]}
        onImport={async ({ rows, rowNumbers, skipDuplicates }) => {
          const result = await crmApi.importLeads({ leads: rows, skipDuplicates });
          fetchLeads();
          return { ...result, modeLabel: "Database import",
            note: result.errors.map(e => `Row ${rowNumbers[e.row - 1]} — ${e.reason}`).join(" · ") };
        }}
      />
    </div>
  );
}
