"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search,
  Plus,
  Bell,
  ShieldCheck,
  Check,
  CalendarClock,
  GraduationCap,
  Users,
  FileSpreadsheet,
  ChevronDown,
  X,
  Keyboard,
  Menu,
  PhoneCall,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useTelephony } from "@/context/TelephonyContext";
import { CRM_PERSONAS } from "@/lib/permissions";

const DEMO_NOTIFICATIONS = [
  {
    id: "n-1",
    title: "Overdue Callback Required",
    description: "Divya Nair requested an urgent evening callback.",
    time: "3h ago",
    unread: true,
    href: "/follow-ups",
    icon: CalendarClock,
    iconColor: "text-[#C3473C]",
    iconBg: "bg-[#C3473C]/15",
  },
  {
    id: "n-2",
    title: "Counselling Session Due Today",
    description: "Aarav Sharma scheduled for Full Stack MERN consultation.",
    time: "4h ago",
    unread: true,
    href: "/counselling",
    icon: GraduationCap,
    iconColor: "text-[#2E7559]",
    iconBg: "bg-[#2E7559]/15",
  },
  {
    id: "n-3",
    title: "Unassigned Queue Prospects",
    description: "3 new walk-in prospects waiting in the distribution queue.",
    time: "5h ago",
    unread: false,
    href: "/queue",
    icon: Users,
    iconColor: "text-[#D97706]",
    iconBg: "bg-[#D97706]/15",
  },
  {
    id: "n-4",
    title: "EOD Filing Reminder",
    description: "Daily dial and connect actuals target locks at 8:00 PM.",
    time: "6h ago",
    unread: false,
    href: "/eod",
    icon: FileSpreadsheet,
    iconColor: "text-[#B07238]",
    iconBg: "bg-[#B07238]/15",
  },
];

export function CrmHeader({ onNewLeadClick, onMenuToggle, isMobileSidebarOpen }) {
  const router = useRouter();
  const { permissions, isPersonaPreview, switchPersona } = useAuth();
  const { setIsSoftphoneOpen, isSoftphoneOpen, callState } = useTelephony();
  const isCallActive = ["DIALING", "RINGING", "CONNECTED", "ENDED"].includes(callState);
  const [searchQuery, setSearchQuery] = useState("");
  const [showNotifications, setShowNotifications] = useState(false);
  const [showRoleSwitcher, setShowRoleSwitcher] = useState(false);
  const [showMobileSearch, setShowMobileSearch] = useState(false);
  const [notifications, setNotifications] = useState(DEMO_NOTIFICATIONS);
  const [personaToast, setPersonaToast] = useState(null);

  const searchInputRef = useRef(null);
  const notifRef = useRef(null);
  const roleRef = useRef(null);

  const unreadCount = notifications.filter((n) => n.unread).length;
  const activePersona = permissions?.persona || CRM_PERSONAS[0];

  // Global hotkey '/' to focus search input
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (
        e.key === "/" &&
        !["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Close popups on click outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setShowNotifications(false);
      }
      if (roleRef.current && !roleRef.current.contains(e.target)) {
        setShowRoleSwitcher(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      router.push(`/leads?search=${encodeURIComponent(searchQuery.trim())}`);
      setShowMobileSearch(false);
    }
  };

  const handleSelectRole = (r) => {
    switchPersona(r.key);
    setShowRoleSwitcher(false);
    setPersonaToast(`Switched to ${r.label} (${r.allowedRoutes.length} modules unlocked)`);
    setTimeout(() => setPersonaToast(null), 3200);
  };

  const handleMarkAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
  };

  return (
    <header className="h-16 px-3 sm:px-6 bg-gradient-to-r from-[#EFE0CC] via-[#F6ECE0] to-[#FFFDF9] border-b border-[#D97706]/30 flex items-center justify-between sticky top-0 z-40 shadow-[0_4px_20px_-3px_rgba(217,119,6,0.12)] w-full backdrop-blur-md">
      {/* Left: Mobile Drawer Hamburger + Skillyards Logo + Search */}
      <div className="flex items-center gap-2 sm:gap-6 min-w-0">
        {/* Mobile Hamburger Drawer Button */}
        <button
          type="button"
          onClick={onMenuToggle}
          aria-label="Toggle navigation drawer"
          className="md:hidden p-2 rounded-xl text-[#D97706] hover:text-[#B45309] hover:bg-white/70 transition-colors active:scale-95 cursor-pointer shrink-0"
        >
          {isMobileSidebarOpen ? <X className="w-5 h-5 text-[#D97706]" /> : <Menu className="w-5 h-5" />}
        </button>

        <Link
          href="/"
          title="Skillyards CRM"
          className="flex items-center group transition-transform active:scale-95 shrink-0"
        >
          <img
            src="/logo/logo-light.svg"
            alt="Skillyards Logo"
            className="h-7 sm:h-8 w-auto object-contain transition-opacity group-hover:opacity-90"
          />
        </Link>

        {/* Global Search Bar (Desktop / Tablet) */}
        <form onSubmit={handleSearchSubmit} className="relative w-56 md:w-80 hidden sm:block">
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search leads (Press '/' to focus)..."
            className="w-full bg-gradient-to-r from-white to-[#FDFBF7] border border-[#D97706]/30 rounded-xl pl-3.5 pr-14 py-1.5 text-xs text-slate-800 placeholder-slate-400 outline-none focus:border-[#D97706] focus:bg-white focus:ring-2 focus:ring-[#D97706]/20 shadow-xs transition-all"
          />
          <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
            <kbd className="hidden md:inline-block px-1.5 py-0.5 text-[9.5px] font-mono text-[#D97706]/70 bg-[#F6E3CC]/60 border border-[#D97706]/25 rounded">
              /
            </kbd>
            <Search className="w-3.5 h-3.5 text-[#D97706] pointer-events-none" />
          </div>
        </form>
      </div>

      {/* Mobile Search Overlay Bar */}
      {showMobileSearch && (
        <div className="sm:hidden absolute top-16 left-0 right-0 bg-[#F6E3CC] border-b border-[#D97706]/25 p-3 z-50 shadow-xl animate-in slide-in-from-top-2 duration-150">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search leads by name, phone or email..."
                className="w-full bg-white border border-[#D97706]/30 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-800 placeholder-slate-400 outline-none focus:border-[#D97706]"
              />
              <Search className="w-4 h-4 text-[#D97706] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
            <button
              type="submit"
              className="bg-[#D97706] hover:bg-[#B45309] text-white font-bold !py-2 !px-3 rounded-xl text-xs shrink-0 shadow-xs"
            >
              Search
            </button>
            <button
              type="button"
              onClick={() => setShowMobileSearch(false)}
              className="p-2 text-slate-500 hover:text-slate-800 rounded-lg transition-colors shrink-0"
              title="Close search"
            >
              <X className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Right Controls */}
      <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
        {/* Mobile Search Toggle */}
        <button
          type="button"
          onClick={() => setShowMobileSearch((prev) => !prev)}
          aria-label="Toggle mobile search"
          className="sm:hidden p-2 text-[#D97706] hover:text-[#B45309] hover:bg-white/70 rounded-xl transition-colors active:scale-95"
          title="Search Leads"
        >
          <Search className="w-4 h-4" />
        </button>

        {/* Role & Persona Switcher */}
        <div className="relative" ref={roleRef}>
          <button
            type="button"
            onClick={() => {
              setShowNotifications(false);
              setShowRoleSwitcher((prev) => !prev);
            }}
            aria-expanded={showRoleSwitcher}
            aria-haspopup="menu"
            className={`px-2 py-1.5 sm:px-2.5 sm:py-1 rounded-full border text-[11px] font-semibold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer ${
              isPersonaPreview
                ? "bg-[#0c1316] text-white border-[#D97706] ring-2 ring-[#D97706]/25"
                : "bg-gradient-to-b from-white to-[#FAF4EB] hover:from-white hover:to-[#F5EADB] border-[#D97706]/30 text-[#92400E] hover:text-[#78350F]"
            }`}
            title={`Persona: ${activePersona.label} (Click to switch)`}
          >
            <ShieldCheck className={`w-3.5 h-3.5 shrink-0 ${isPersonaPreview ? "text-[#F59E0B]" : "text-[#D97706]"}`} />
            <span className="truncate max-w-[90px] sm:max-w-none">{activePersona.shortLabel}</span>
            <ChevronDown className={`w-3 h-3 shrink-0 transition-transform ${showRoleSwitcher ? "rotate-180" : ""} ${isPersonaPreview ? "text-[#F59E0B]" : "text-[#D97706]/70"}`} />
          </button>

          {showRoleSwitcher && (
            <div className="absolute right-0 mt-2 w-[calc(100vw-2rem)] sm:w-80 max-w-sm bg-gradient-to-b from-white via-[#FAF6EE] to-[#F5EBDE] border border-[#D97706]/35 rounded-2xl shadow-2xl p-2.5 z-[60] animate-in fade-in zoom-in-95 duration-150 text-left">
              <div className="px-2.5 py-1.5 border-b border-[rgba(71,86,87,0.12)] mb-1.5 flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-[#1C2527]">Switch CRM Persona</p>
                  <p className="text-[10px] text-[#5A6E71]">Preview role permissions instantly</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRoleSwitcher(false)}
                  className="p-1 rounded text-[#7e939a] hover:text-[#1C2527] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-1">
                {CRM_PERSONAS.map((r) => {
                  const isActive = activePersona.key === r.key;

                  return (
                    <button
                      key={r.key}
                      type="button"
                      onClick={() => handleSelectRole(r)}
                      className={`w-full p-2.5 rounded-xl text-left transition-all flex items-start justify-between gap-2 cursor-pointer ${
                        isActive
                          ? "bg-white border border-[#D97706]/45 shadow-xs ring-1 ring-[#D97706]/20"
                          : "hover:bg-white/70 border border-transparent"
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#1C2527]">{r.label}</span>
                          {isActive && (
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#2E7559]/15 text-[#2E7559] font-bold">
                              Active
                            </span>
                          )}
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#FAF6EE] border border-[rgba(71,86,87,0.14)] text-[#5A6E71] font-mono">
                            {r.allowedRoutes.length} modules
                          </span>
                        </div>
                        <p className="text-[10.5px] text-[#5A6E71] mt-0.5 leading-snug">{r.description}</p>
                      </div>
                      {isActive && <Check className="w-4 h-4 text-[#2E7559] shrink-0 mt-0.5" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {personaToast && (
            <div className="fixed top-18 right-4 sm:right-6 z-[70] px-3.5 py-2 rounded-xl bg-[#0c1316] text-white border border-[#D97706]/45 shadow-xl text-xs font-semibold flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
              <ShieldCheck className="w-4 h-4 text-[#F59E0B] shrink-0" />
              <span>{personaToast}</span>
            </div>
          )}
        </div>

        {/* Notifications Dropdown */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setShowNotifications((prev) => !prev)}
            aria-label="View notifications"
            className="p-2 relative text-[#D97706] hover:text-[#B45309] bg-gradient-to-b from-white to-[#FAF4EB] hover:from-white hover:to-[#F5EADB] border border-[#D97706]/25 rounded-xl transition-all active:scale-95 cursor-pointer shadow-xs"
            title="Activity Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="w-2 h-2 rounded-full bg-[#D97706] absolute top-2 right-2 ring-2 ring-[#F6E3CC] shadow-[0_0_6px_rgba(217,119,6,0.6)]" />
            )}
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-2 w-[calc(100vw-2rem)] sm:w-88 max-w-sm bg-[#FAF6EE] border border-[rgba(71,86,87,0.2)] rounded-2xl shadow-2xl p-3 z-50 animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-[rgba(71,86,87,0.12)] px-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-[#1C2527]">Notifications</span>
                  {unreadCount > 0 && (
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-[#D97706] text-white">
                      {unreadCount} new
                    </span>
                  )}
                </div>
                {unreadCount > 0 && (
                  <button
                    onClick={handleMarkAllRead}
                    className="text-[10.5px] text-[#D97706] hover:text-[#B45309] hover:underline font-semibold"
                  >
                    Mark all read
                  </button>
                )}
              </div>

              <div className="space-y-1.5 max-h-80 overflow-y-auto">
                {notifications.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      onClick={() => setShowNotifications(false)}
                      className={`block p-2.5 rounded-xl border transition-all ${item.unread
                        ? "bg-white border-[rgba(71,86,87,0.2)] shadow-xs"
                        : "bg-white/50 border-transparent hover:bg-white"
                        }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <div className={`w-7 h-7 rounded-lg ${item.iconBg} ${item.iconColor} flex items-center justify-center shrink-0 mt-0.5`}>
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <p className="text-xs font-bold text-[#1C2527] truncate">{item.title}</p>
                            <span className="text-[10px] text-[#7e939a] shrink-0">{item.time}</span>
                          </div>
                          <p className="text-[11px] text-[#5A6E71] mt-0.5 line-clamp-2 leading-relaxed">
                            {item.description}
                          </p>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>

              <div className="pt-2 mt-2 border-t border-[rgba(71,86,87,0.1)] text-center">
                <Link
                  href="/follow-ups"
                  onClick={() => setShowNotifications(false)}
                  className="text-[11px] font-bold text-[#D97706] hover:text-[#B45309] hover:underline"
                >
                  View All Action Reminders →
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* WebRTC Softphone Dialer Toggle */}
        <button
          type="button"
          onClick={() => setIsSoftphoneOpen((prev) => !prev)}
          aria-label="Toggle Softphone Dialer"
          className={`p-2 relative rounded-xl transition-all cursor-pointer active:scale-95 ${isCallActive
            ? "bg-rose-500 text-white animate-pulse shadow-md shadow-rose-500/30"
            : isSoftphoneOpen
              ? "bg-[#D97706] text-white shadow-xs"
              : "text-[#D97706] hover:text-[#B45309] hover:bg-white/80"
            }`}
          title="Toggle WebRTC Softphone (Hotkey: D)"
        >
          <PhoneCall className="w-4 h-4" />
          {isCallActive && (
            <span className="w-2 h-2 rounded-full bg-emerald-400 absolute top-1.5 right-1.5 ring-2 ring-white animate-ping" />
          )}
        </button>

        {/* Fast Action */}
        <button
          onClick={onNewLeadClick}
          className="crm-btn-primary !py-1.5 !px-3 sm:!px-4 text-xs font-bold shadow-md hover:shadow-lg transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
          title="Shortcut: Press 'N'"
        >
          <Plus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">New Lead</span>
          <span className="sm:hidden">Add</span>
          <kbd className="hidden lg:inline-block ml-1 px-1 py-0.2 text-[9px] font-mono bg-white/20 text-white rounded">
            N
          </kbd>
        </button>
      </div>
    </header>
  );
}

