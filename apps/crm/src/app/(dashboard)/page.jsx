"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Loader2 } from "lucide-react";
import { crmApi } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { getStatusBadgeClass, formatStatusLabel } from "@/lib/status";
export default function DashboardPage() {
  const { permissions } = useAuth();
  const [error, setError] = useState(false);
  const [leads, setLeads] = useState([]);
  const [totalLeads, setTotalLeads] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      try {
        const res = await crmApi.getLeads({ limit: 8 });
        setLeads(res.items);
        setTotalLeads(res.pagination.total);
      } catch {
        setError(true);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  return (
    <div className="space-y-7 max-w-7xl mx-auto">
      <h1 className="crm-page-title text-2xl font-bold">
        {permissions.isManager ? "All leads" : "My leads"}
        {!loading && !error && <span className="ml-3 tabular-nums">{totalLeads}</span>}
      </h1>
      {/* Recent Leads Table Box */}
      <div id="recent-prospects" className="crm-panel overflow-hidden scroll-mt-20">
        {/* Table Header Bar */}
        <div className="px-6 py-4 flex items-center justify-between border-b border-[#D97706]/20 bg-gradient-to-r from-[#FFFDF9] via-[#FAF6EE] to-[#F4ECDF]">
          <div>
            <h2 className="text-sm font-bold text-[#1C2527]">Recent Prospects</h2>
            <p className="text-xs text-[#5A6E71]">Most recently registered leads in your pipeline</p>
          </div>
          <Link
            href="/leads"
            className="flex items-center gap-1 text-xs font-bold text-[#D97706] hover:text-[#B45309] transition-colors"
          >
            <span>View All Pipeline</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {loading ? (
          <div className="py-20 flex items-center justify-center text-[#5A6E71] gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-[#D97706]" />
            <span className="text-xs font-medium">Loading leads data...</span>
          </div>
        ) : error ? <p className="p-6" role="alert">Could not load leads. Refresh to retry.</p> : leads.length === 0 ? (
          <div className="py-20 text-center text-[#7E9396] text-xs">
            No leads found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="crm-table">
              <thead className="crm-thead">
                <tr>
                  <th className="crm-th">Prospect Details</th>
                  <th className="crm-th">Contact Info</th>
                  <th className="crm-th">Lifecycle Status</th>
                  <th className="crm-th">Assigned Representative</th>
                  <th className="crm-th">Created Date</th>
                  <th className="crm-th text-right">Action</th>
                </tr>
              </thead>
              <tbody className="crm-tbody">
                {leads.map((lead) => {
                  const leadName = lead.fullName || lead.name || "Unnamed";
                  const initial = leadName.charAt(0).toUpperCase();

                  return (
                    <tr key={lead.id} className="crm-tr group">
                      <td className="crm-td">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-[#D97706]/15 border border-[#D97706]/25 text-[#B45309] font-bold text-xs flex items-center justify-center shrink-0">
                            {initial}
                          </div>
                          <div>
                            <Link
                              href={`/leads/${lead.id}`}
                              className="crm-lead-link font-bold text-xs"
                            >
                              {leadName}
                            </Link>
                            <div className="text-[10.5px] text-[#7E9396] font-mono mt-0.5">
                              ID: #{lead.id?.slice(0, 8) || "N/A"}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="crm-td">
                        <div className="text-xs font-semibold text-[#1C2527]">
                          {lead.normalizedPhone || lead.phone || "-"}
                        </div>
                        <div className="text-[11px] text-[#5A6E71] mt-0.5">
                          {lead.normalizedEmail || lead.email || "No email"}
                        </div>
                      </td>
                      <td className="crm-td">
                        <span className={getStatusBadgeClass(lead.status)}>
                          {formatStatusLabel(lead.status)}
                        </span>
                      </td>
                      <td className="crm-td">
                        {lead.assignedToUserName ? (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAF6EE] border border-[rgba(71,86,87,0.18)] text-xs text-[#2E3E41] font-medium">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#D97706]" />
                            <span>{lead.assignedToUserName}</span>
                          </div>
                        ) : (
                          <span className="text-[#889C9E] italic text-xs">Unassigned</span>
                        )}
                      </td>
                      <td className="crm-td text-xs text-[#5A6E71]">
                        {new Date(lead.createdAt).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </td>
                      <td className="crm-td text-right">
                        <Link
                          href={`/leads/${lead.id}`}
                          className="crm-btn-secondary !py-1 !px-2.5 text-[11px]"
                        >
                          <span>Open</span>
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
