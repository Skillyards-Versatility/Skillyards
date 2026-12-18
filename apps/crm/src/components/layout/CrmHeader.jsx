"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, Plus, ShieldCheck, X, Menu } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
export function CrmHeader({ onNewLeadClick, onMenuToggle, isMobileSidebarOpen }) {
  const router = useRouter();
  const { permissions, user } = useAuth();
  const [searchQuery, setSearchQuery] = useState("");
  const [showMobileSearch, setShowMobileSearch] = useState(false);
  const searchInputRef = useRef(null);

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

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      router.push(`/leads?search=${encodeURIComponent(searchQuery.trim())}`);
      setShowMobileSearch(false);
    }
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

        <span className="hidden sm:flex items-center gap-2 text-xs font-semibold">
          <ShieldCheck className="w-4 h-4" />
          {user.name} · {permissions.persona?.label}
        </span>

        {permissions.isManager && <button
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
        </button>}
      </div>
    </header>
  );
}

