"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CrmSidebar } from "@/components/layout/CrmSidebar";
import { CrmHeader } from "@/components/layout/CrmHeader";
import { NewLeadModal } from "@/components/leads/NewLeadModal";
import { Keyboard, X, ShieldAlert, ArrowRight, RotateCcw } from "lucide-react";

import { useAuth } from "@/context/AuthContext";
import { TelephonyProvider, useTelephony } from "@/context/TelephonyContext";
import { SoftphoneDrawer } from "@/components/telephony/SoftphoneDrawer";
import { CrmChatbotWidget } from "@/components/chatbot/CrmChatbotWidget";

function DashboardLayoutContent({ children }) {
  const pathname = usePathname() || "/";
  const isFullBleedPage = pathname === "/inbox";
  const { permissions, resetPersona } = useAuth();
  const isRouteAllowed = permissions?.canAccessRoute ? permissions.canAccessRoute(pathname) : true;

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const { setIsSoftphoneOpen, isSoftphoneOpen, callState } = useTelephony();

  // Global hotkeys: 'N' for New Lead, 'D' for Dialer, '?' for shortcuts, 'Escape' to close
  useEffect(() => {
    const handleKeyDown = (e) => {
      const activeTag = document.activeElement?.tagName;
      if (["INPUT", "TEXTAREA"].includes(activeTag)) return;

      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        setIsModalOpen(true);
      } else if (e.key === "?") {
        e.preventDefault();
        setShowShortcutsModal((prev) => !prev);
      } else if (e.key === "Escape") {
        setIsModalOpen(false);
        setShowShortcutsModal(false);
        setIsMobileSidebarOpen(false);
        if (callState === "IDLE") {
          setIsSoftphoneOpen(false);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [callState, setIsSoftphoneOpen]);

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-[radial-gradient(135%_100%_at_50%_0%,#FFFDF9_0%,#F5E8D6_40%,#EBD8BE_75%,#DFC5A4_100%)] text-[#1C2527] selection:bg-[#D97706]/30 selection:text-[#1C2527]">
      {/* Full-Width Top Header containing permanent Skillyards Logo, Search, Persona Switcher & Notifications */}
      <CrmHeader
        onNewLeadClick={() => setIsModalOpen(true)}
        onMenuToggle={() => setIsMobileSidebarOpen((prev) => !prev)}
        isMobileSidebarOpen={isMobileSidebarOpen}
      />

      {/* Workspace Area: Collapsible Sidebar on Left + Content View on Right */}
      <div className="flex-1 flex min-w-0 overflow-hidden">
        <CrmSidebar
          isMobileOpen={isMobileSidebarOpen}
          onMobileClose={() => setIsMobileSidebarOpen(false)}
        />
        {!isRouteAllowed ? (
          <main className="flex-1 p-4 sm:p-8 overflow-y-auto min-w-0 flex items-center justify-center">
            <div className="max-w-lg w-full bg-[#FAF6EE] border border-[rgba(217,119,6,0.3)] rounded-2xl p-6 sm:p-8 shadow-xl text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#D97706]/15 border border-[#D97706]/35 text-[#D97706] flex items-center justify-center mx-auto">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#0c1316] text-[#F59E0B] text-[10.5px] font-bold uppercase tracking-wider">
                  Role Permission Preview
                </span>
                <h2 className="text-lg font-extrabold text-[#1C2527]">
                  Restricted for {permissions?.persona?.label}
                </h2>
                <p className="text-xs text-[#5A6E71] leading-relaxed">
                  The <code className="font-mono text-[#B45309] font-semibold">{pathname}</code> module requires higher role permissions (e.g. Sales Manager / Admin). Sidebar modules and page actions have automatically adapted to this persona.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                <Link
                  href="/"
                  className="crm-btn-secondary !py-2 !px-4 text-xs flex items-center gap-1.5"
                >
                  <span>Go to Allowed Dashboard</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
                <button
                  type="button"
                  onClick={resetPersona}
                  className="crm-btn-primary !py-2 !px-4 text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Switch Back to Admin</span>
                </button>
              </div>
            </div>
          </main>
        ) : isFullBleedPage ? (
          <main className="flex-1 h-full overflow-hidden flex flex-col min-h-0 min-w-0">{children}</main>
        ) : (
          <main className="flex-1 p-3.5 sm:p-5 md:p-6 lg:p-8 overflow-y-auto min-w-0">
            <div className="w-full max-w-7xl xl:max-w-[1440px] 2xl:max-w-[1540px] mx-auto min-w-0">
              {children}
            </div>
          </main>
        )}
      </div>

      {/* Persistent Floating Softphone Widget & Disposition Runner (Disabled for now per documentation) */}
      {/* <SoftphoneDrawer /> */}

      {/* Persistent Bottom-Right CRM AI Copilot Chatbot */}
      <CrmChatbotWidget />

      {/* Keyboard Shortcuts Cheatsheet Modal */}
      {showShortcutsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-md transition-all">
          <div className="w-full max-w-sm bg-[#FAF6EE] border border-[rgba(71,86,87,0.2)] rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-[#0c1316] px-5 py-3.5 flex items-center justify-between border-b border-[rgba(98,146,158,0.2)]">
              <div className="flex items-center gap-2">
                <Keyboard className="w-4 h-4 text-[#D97706]" />
                <h3 className="text-sm font-bold text-white tracking-wide">Quick Hotkeys</h3>
              </div>
              <button
                onClick={() => setShowShortcutsModal(false)}
                className="p-1 rounded text-[#7e939a] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              {[
                { key: "N", desc: "Open Register New Lead modal from anywhere" },
                { key: "/", desc: "Focus Global Search in top navbar" },
                { key: "?", desc: "Toggle this Keyboard Shortcuts guide" },
                { key: "Esc", desc: "Close any open modal or dropdown" },
              ].map((item, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-[rgba(71,86,87,0.12)] text-xs shadow-xs"
                >
                  <span className="text-[#1C2527] font-medium">{item.desc}</span>
                  <kbd className="px-2 py-1 rounded bg-[#0c1316] text-white font-mono text-xs font-bold border border-[rgba(98,146,158,0.3)] shadow-xs">
                    {item.key}
                  </kbd>
                </div>
              ))}

              <div className="pt-2 text-center">
                <button
                  onClick={() => setShowShortcutsModal(false)}
                  className="crm-btn-primary !py-1.5 !px-4 text-xs mx-auto"
                >
                  Got It
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* New Lead Modal */}
      {isModalOpen && (
        <NewLeadModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onSuccess={() => {
            setIsModalOpen(false);
            window.location.reload();
          }}
        />
      )}
    </div>
  );
}

export default function DashboardLayout({ children }) {
  return (
    <TelephonyProvider>
      <DashboardLayoutContent>{children}</DashboardLayoutContent>
    </TelephonyProvider>
  );
}
