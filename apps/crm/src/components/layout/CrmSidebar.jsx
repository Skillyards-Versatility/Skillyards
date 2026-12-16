"use client";

import React, { useRef, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  CalendarClock,
  GraduationCap,
  FileSpreadsheet,
  CopyCheck,
  ChevronDown,
  ChevronRight,
  ArrowRight,
  X,
  Settings,
  Plus,
  Award,
  Layers,
  Workflow,
  MessageSquare,
  Target,
  Trophy,
  BarChart3,
  GitBranch,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";

// Primary Navigation Activity Items
const NAV_ITEMS = [
  { label: "Dashboard", href: "/", icon: LayoutDashboard },
  { label: "Executive Analytics", href: "/analytics", icon: BarChart3, badge: "MIS", hasSubmenu: true },
  { label: "Leads", href: "/leads", icon: Users, badge: "9", hasSubmenu: true },
  { label: "Lead Routing & SLA", href: "/routing", icon: GitBranch, badge: "Auto", hasSubmenu: true },
  { label: "Marketing Campaigns", href: "/campaigns", icon: Target, hasSubmenu: true },
  { label: "Duplicate Reviews", href: "/duplicates", icon: CopyCheck, badge: "1" },
  { label: "Call Queue", href: "/queue", icon: Users },
  { label: "Follow-ups", href: "/follow-ups", icon: CalendarClock },
  { label: "Omnichannel Inbox", href: "/inbox", icon: MessageSquare, badge: "3", hasSubmenu: true },
  { label: "Counselling", href: "/counselling", icon: GraduationCap, hasSubmenu: true },
  { label: "Admissions & Fees", href: "/admissions", icon: Award, hasSubmenu: true },
  { label: "Sales Incentives", href: "/incentives", icon: Trophy },
  { label: "Academic Batches", href: "/cohorts", icon: Layers, hasSubmenu: true },
  { label: "Drip Cadences", href: "/cadences", icon: Workflow, hasSubmenu: true },
  { label: "EOD Reports", href: "/eod", icon: FileSpreadsheet },
];

// Sub-Panel Operations Tree for each section
const SECTION_DETAILS = {
  "/": {
    title: "Command Center",
    category: "Workspace Overview",
    items: [
      { label: "Sales KPI Summary", href: "/" },
      { label: "Recent Prospects", href: "/#recent-prospects" },
    ],
  },
  "/analytics": {
    title: "Executive MIS & Analytics",
    category: "Business Intelligence",
    items: [
      { label: "Funnel Conversion MIS", href: "/analytics#funnel" },
      { label: "Counsellor Leaderboard", href: "/analytics#leaderboard" },
    ],
  },
  "/leads": {
    title: "Leads Pipeline",
    category: "Lead Operations",
    items: [
      { label: "All Registered Leads", href: "/leads" },
      { label: "New Prospects", href: "/leads?status=new", count: 9 },
      { label: "Contacted Leads", href: "/leads?status=contacted" },
      { label: "In Follow-up", href: "/leads?status=follow_up" },
      { label: "Counselling Scheduled", href: "/leads?status=counselling_scheduled" },
      { label: "Qualified Prospects", href: "/leads?status=qualified", count: 4 },
      { label: "Converted / Closed", href: "/leads?status=converted" },
      { label: "Cold / Lost", href: "/leads?status=lost" },
    ],
  },
  "/routing": {
    title: "Auto Lead Routing",
    category: "Distribution & SLA",
    items: [
      { label: "Course & Round-Robin Rules", href: "/routing" },
      { label: "Rep Capacity Caps", href: "/routing?tab=capacity" },
      { label: "SLA Timer & Escalations", href: "/routing?tab=sla" },
    ],
  },
  "/campaigns": {
    title: "Campaign Attribution",
    category: "Marketing & Growth",
    items: [
      { label: "Active Campaigns", href: "/campaigns" },
      { label: "Channel Performance", href: "/campaigns?tab=performance" },
      { label: "Launch Campaign & UTM", href: "/campaigns?tab=create" },
    ],
  },
  "/duplicates": {
    title: "Duplicate Reviews",
    category: "Data Hygiene",
    items: [
      { label: "Pending Review", href: "/duplicates", count: 1 },
      { label: "Resolved Cases", href: "/duplicates?tab=resolved_existing_lead" },
      { label: "All Duplicate Cases", href: "/duplicates?tab=all" },
    ],
  },
  "/queue": {
    title: "Call Queue",
    category: "Distribution Queue",
    items: [
      { label: "Unassigned Pool", href: "/queue" },
      { label: "My Assigned Queue", href: "/queue?tab=my_queue" },
      { label: "Team Capacity & Roster", href: "/queue?tab=teams" },
    ],
  },
  "/follow-ups": {
    title: "Follow-up Agenda",
    category: "Schedule & Agenda",
    items: [
      { label: "All Agenda Tasks", href: "/follow-ups" },
      { label: "Overdue Reminders", href: "/follow-ups?filter=overdue" },
      { label: "Due Today", href: "/follow-ups?filter=dueToday" },
      { label: "Upcoming Calls", href: "/follow-ups?filter=upcoming" },
    ],
  },
  "/inbox": {
    title: "Omnichannel Communications",
    category: "Conversational Sales",
    items: [
      { label: "All Active Chats", href: "/inbox" },
      { label: "WhatsApp Direct", href: "/inbox?channel=whatsapp" },
      { label: "Unread Messages", href: "/inbox?filter=unread", count: 3 },
      { label: "Cadence Drip Replies", href: "/inbox?filter=drip" },
    ],
  },
  "/counselling": {
    title: "Counselling Sessions",
    category: "Student Admissions",
    items: [
      { label: "All Sessions", href: "/counselling" },
      { label: "Scheduled / Booked", href: "/counselling?tab=scheduled" },
      { label: "Completed Sessions", href: "/counselling?tab=completed" },
      { label: "Enrolled Students", href: "/counselling?tab=enrolled" },
    ],
  },
  "/admissions": {
    title: "Admissions & Fees",
    category: "Financials & Cohorts",
    items: [
      { label: "All Enrollments", href: "/admissions" },
      { label: "Fully Paid", href: "/admissions?tab=fully_paid" },
      { label: "Balance Pending", href: "/admissions?tab=partial_paid" },
    ],
  },
  "/incentives": {
    title: "Incentives & Payouts",
    category: "Gamification & Payroll",
    items: [
      { label: "Sales Leaderboard", href: "/incentives" },
      { label: "Commission Slabs Policy", href: "/incentives?tab=slabs" },
      { label: "Pending Payout Approvals", href: "/incentives?tab=pending_approval" },
    ],
  },
  "/cohorts": {
    title: "Academic Batches",
    category: "EdTech Operations",
    items: [
      { label: "Active Live Cohorts", href: "/cohorts" },
      { label: "Capacity & Seat Ledger", href: "/cohorts?tab=table" },
    ],
  },
  "/cadences": {
    title: "Drip Automation",
    category: "Lead Nurturing",
    items: [
      { label: "Visual Workflow Flowchart", href: "/cadences" },
      { label: "Active Sequences", href: "/cadences?tab=sequences" },
      { label: "1-Click EdTech Recipes", href: "/cadences?tab=recipes" },
    ],
  },
  "/eod": {
    title: "Daily Actuals & Filing",
    category: "EOD Telecalling",
    items: [
      { label: "Daily Call Filing", href: "/eod" },
      { label: "History & Supervisor Review", href: "/eod?tab=history" },
    ],
  },
};

export function CrmSidebar({ isMobileOpen = false, onMobileClose }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, crmRoles, permissions } = useAuth();

  const [activeSection, setActiveSection] = useState("/");
  const [isOpen, setIsOpen] = useState(true);
  const [selectedSubHref, setSelectedSubHref] = useState("");

  const visibleNavItems = NAV_ITEMS.filter((item) =>
    permissions?.canAccessRoute ? permissions.canAccessRoute(item.href) : true
  );

  const audioRef = useRef(null);
  const lastSoundPlayedRef = useRef(0);

  // Sync active section and sub-item with current URL, query params & active role permissions
  useEffect(() => {
    const matching = visibleNavItems.find((item) =>
      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)
    );
    if (matching) {
      setActiveSection(matching.href);
    } else {
      setActiveSection("/");
    }
    const qs = searchParams?.toString();
    const hash = typeof window !== "undefined" ? window.location.hash : "";
    const full = pathname + (qs ? `?${qs}` : "") + (hash && !qs ? hash : "");
    setSelectedSubHref(full);

    // Auto-close mobile drawer on route change
    if (isMobileOpen && onMobileClose) {
      onMobileClose();
    }
  }, [pathname, searchParams, permissions?.personaKey]);

  const playClickSound = () => {
    try {
      const now = Date.now();
      if (now - lastSoundPlayedRef.current < 200) return;
      lastSoundPlayedRef.current = now;

      if (!audioRef.current && typeof Audio !== "undefined") {
        audioRef.current = new Audio("/audio/button-click-sound.mp3");
        audioRef.current.volume = 0.35;
      }
      if (audioRef.current) {
        audioRef.current.currentTime = 0;
        audioRef.current.play().catch(() => { });
      }
    } catch { }
  };

  const handleActivityClick = (item, isMobile = false) => {
    playClickSound();
    if (activeSection === item.href) {
      // Toggle drawer if active icon clicked
      setIsOpen((prev) => !prev);
    } else {
      setActiveSection(item.href);
      setSelectedSubHref(item.href);
      setIsOpen(true);
      router.push(item.href);
    }
  };

  const rawSectionData =
    SECTION_DETAILS[activeSection] ||
    SECTION_DETAILS["/"] || {
      title: "Explorer",
      category: "Operations",
      items: [],
    };

  const currentSectionData = {
    ...rawSectionData,
    items: (rawSectionData.items || []).filter((sub) =>
      permissions?.canAccessRoute ? permissions.canAccessRoute(sub.href) : true
    ),
  };

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex shrink-0 h-full select-none">
      {/* =========================================================================
          TIER 1: PRIMARY ACTIVITY BAR (Narrow Vertical Icon Strip ~56px)
          Warm Gold/Linen aesthetic matching CRM branding
          ========================================================================= */}
      <div className="w-14 bg-gradient-to-b from-[#F5E2CC] via-[#EBCFB0] to-[#DFBE99] border-r border-[#D97706]/35 flex flex-col items-center justify-between py-2 h-full z-20 shadow-[2px_0_12px_rgba(217,119,6,0.08)] overflow-hidden shrink-0">
        {/* Navigation Icons (Scrollable without scrollbar if viewport is short) */}
        <div className="flex-1 flex flex-col items-center gap-2 w-full py-1 overflow-y-auto overflow-x-hidden no-scrollbar">
          {/* Mobile Top Dismiss Button */}
          {isMobile && (
            <button
              type="button"
              onClick={onMobileClose}
              className="w-10 h-10 rounded-xl flex items-center justify-center text-[#D97706] hover:text-white hover:bg-[#D97706] bg-white/70 border border-[#D97706]/25 mb-1 shrink-0 cursor-pointer active:scale-95 transition-all shadow-xs"
              title="Close Drawer"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isSelected = activeSection === item.href;

            return (
              <div key={item.href} className="relative group w-full flex justify-center shrink-0">
                <button
                  type="button"
                  onClick={() => handleActivityClick(item, isMobile)}
                  title={item.label}
                  className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-150 cursor-pointer ${isSelected
                    ? "text-white bg-gradient-to-br from-[#F59E0B] via-[#D97706] to-[#B45309] shadow-md shadow-[#D97706]/40 border border-[#B45309]"
                    : "text-[#92400E] hover:text-[#78350F] hover:bg-white/80 hover:shadow-xs"
                    }`}
                >
                  {/* Active vertical left bar indicator */}
                  {isSelected && (
                    <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] bg-white rounded-r shadow-xs" />
                  )}

                  <Icon
                    className={`w-5 h-5 transition-colors ${isSelected
                      ? "text-white"
                      : "text-[#92400E] group-hover:text-[#78350F]"
                      }`}
                  />

                  {/* Badge Pill (Anchored at top-right corner so it NEVER invades or disrupts vertical icon spacing) */}
                  {item.badge && (
                    <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#D97706] text-white text-[9.5px] font-bold flex items-center justify-center shadow-xs border-2 border-[#F6E3CC] pointer-events-none z-10">
                      {item.badge}
                    </span>
                  )}
                </button>

                {/* Floating tooltip (desktop only) */}
                {!isMobile && (
                  <div className="absolute left-full top-1/2 -translate-y-1/2 ml-2 px-2.5 py-1 rounded-md bg-slate-900 text-white text-xs font-medium whitespace-nowrap shadow-xl z-50 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150">
                    {item.label}
                    <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-slate-900" />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Bottom: User Profile Avatar */}
        <div className="flex flex-col items-center gap-2 w-full pt-2 pb-2 border-t border-[#D97706]/25 shrink-0 bg-gradient-to-b from-[#E7CCAE] to-[#DCBA94]">
          <div
            title={`${user?.name || "User"} (${crmRoles?.[0] || "Staff"})`}
            className="w-8 h-8 rounded-full bg-gradient-to-br from-[#D97706] to-[#B45309] text-white flex items-center justify-center font-bold text-xs uppercase shadow-sm border-2 border-white cursor-pointer hover:scale-105 active:scale-95 transition-transform"
          >
            {user?.name ? user.name[0] : "P"}
          </div>
        </div>
      </div>

      {/* =========================================================================
          TIER 2: OPERATIONS DRAWER / EXPLORER PANEL (~240px)
          Can be collapsed via the close button or clicking active icon
          ========================================================================= */}
      <div
        className={`bg-gradient-to-b from-[#FCF8F2] via-[#F7EFE2] to-[#EFE1CE] border-r border-[#D97706]/25 flex flex-col h-full overflow-hidden transition-[width,opacity] duration-200 ease-in-out z-10 shadow-xl ${isOpen ? "w-60 opacity-100" : "w-0 opacity-0 pointer-events-none border-r-0"
          }`}
      >
        {/* Panel Header */}
        <div className="h-14 px-3.5 flex items-center justify-between border-b border-[#D97706]/20 bg-gradient-to-r from-[#F6E6D2] to-[#EFE0CA] shrink-0 min-w-[240px]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2 h-2 rounded-full bg-[#D97706] shadow-[0_0_6px_rgba(217,119,6,0.5)]" />
            <div className="min-w-0">
              <span className="text-xs font-bold tracking-wider text-[#1C2527] uppercase truncate block">
                {currentSectionData.title}
              </span>
              <span className="text-[10px] text-[#7e939a] font-medium truncate block">
                {currentSectionData.category}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              playClickSound();
              setIsOpen(false);
            }}
            title="Collapse Drawer"
            aria-label="Collapse drawer"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[#7e939a] hover:text-[#1C2527] hover:bg-black/5 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Panel Content (Sub-items) */}
        <div className="flex-1 py-3 px-2 overflow-y-auto overflow-x-hidden no-scrollbar space-y-1 min-w-[240px]">
          {(() => {
            const hasExactSubMatch = currentSectionData.items.some(
              (s) =>
                selectedSubHref === s.href ||
                (!selectedSubHref && pathname === s.href && !s.href.includes("?")) ||
                (selectedSubHref === pathname && s.href === pathname)
            );
            const isViewingCurrentSection =
              activeSection === "/"
                ? pathname === "/"
                : pathname.startsWith(activeSection);

            return currentSectionData.items.map((sub, idx) => {
              const isSubActive = hasExactSubMatch
                ? selectedSubHref === sub.href ||
                  (!selectedSubHref && pathname === sub.href && !sub.href.includes("?")) ||
                  (selectedSubHref === pathname && sub.href === pathname)
                : isViewingCurrentSection && idx === 0;

              return (
                <Link
                  key={idx}
                  href={sub.href}
                  onClick={() => {
                    playClickSound();
                    setSelectedSubHref(sub.href);
                    if (typeof window !== "undefined") {
                      window.dispatchEvent(new CustomEvent("lead-status-filter-change"));
                    }
                    if (isMobile && onMobileClose) onMobileClose();
                  }}
                  className={`group/sub flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-xs transition-all duration-150 cursor-pointer ${isSubActive
                    ? "bg-gradient-to-r from-[#FDEFD9] to-[#F5DEC0] text-[#92400E] font-bold shadow-xs border border-[#D97706]/35"
                    : "bg-transparent text-[#475657] hover:text-[#92400E] hover:bg-[#F9EDE0] hover:font-bold font-medium"
                    }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 transition-all duration-150 ${isSubActive
                        ? "bg-[#D97706] scale-125 shadow-[0_0_6px_rgba(217,119,6,0.5)]"
                        : "bg-[#D97706]/40 group-hover/sub:bg-[#D97706] group-hover/sub:scale-125"
                        }`}
                    />
                    <span className="truncate">{sub.label}</span>
                  </div>

                  {sub.count !== undefined && (
                    <span
                      className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full transition-colors ${isSubActive
                        ? "bg-[#D97706]/20 text-[#D97706]"
                        : "bg-black/5 text-[#5A6E71] group-hover/sub:bg-[#D97706]/20 group-hover/sub:text-[#D97706]"
                        }`}
                    >
                      {sub.count}
                    </span>
                  )}
                </Link>
              );
            });
          })()}

          {/* Quick Shortcuts Box */}
          <div className="mt-4 pt-3 border-t border-[rgba(71,86,87,0.12)] space-y-1">
            <span className="text-[10px] font-bold tracking-wider text-[#7e939a] uppercase px-2 mb-1 block">
              Quick Shortcuts
            </span>
            <button
              type="button"
              onClick={() => {
                playClickSound();
                if (typeof window !== "undefined") {
                  window.dispatchEvent(new Event("open-new-lead-modal"));
                }
                if (isMobile && onMobileClose) onMobileClose();
              }}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-[#475657] hover:text-[#D97706] hover:bg-[#F6E3CC]/60 transition-colors cursor-pointer text-left"
            >
              <Plus className="w-3.5 h-3.5 text-[#D97706]" />
              <span>Register New Lead</span>
            </button>
          </div>
        </div>

        {/* Panel Footer */}
        <div className="p-3 border-t border-[rgba(71,86,87,0.12)] bg-[#F5EEDB]/50 flex items-center justify-between text-[11px] text-[#5A6E71] shrink-0 min-w-[240px]">
          <span className="truncate font-medium">
            {permissions?.persona?.shortLabel || "Skillyards CRM"} ({visibleNavItems.length}/{NAV_ITEMS.length})
          </span>
          <span className="flex items-center gap-1.5 text-emerald-600 font-semibold text-[10.5px]">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Live
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Docked Sidebar */}
      <aside className="hidden md:flex shrink-0 h-full select-none">
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile & Small Tablet Drawer Overlay */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden animate-in fade-in duration-200">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity duration-200"
            onClick={onMobileClose}
          />

          {/* Drawer Content */}
          <div className="relative z-10 flex h-full shadow-2xl animate-in slide-in-from-left duration-200">
            {renderSidebarContent(true)}
          </div>
        </div>
      )}
    </>
  );
}
