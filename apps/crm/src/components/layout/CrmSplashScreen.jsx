"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

const SPLASH_EXIT_START_MS = 1760;
const SPLASH_TOTAL_MS = 2200;

const STATUS_STAGES = [
  { at: 0, text: "Initializing Command Center" },
  { at: 620, text: "Syncing Lead Pipeline & SLA" },
  { at: 1240, text: "Preparing Workspace" },
];

function SplashBackdrop() {
  return (
    <>
      {/* Subtle architectural grid */}
      <div className="crm-splash-grid absolute inset-0 pointer-events-none" />

      {/* Warm amber & steel-teal ambient aura orbs */}
      <div
        className="crm-splash-orb absolute -top-24 left-1/2 -translate-x-1/2 w-[540px] h-[540px] rounded-full pointer-events-none"
        style={{
          background:
            "radial-gradient(circle, rgba(217,119,6,0.20) 0%, rgba(217,119,6,0.06) 45%, transparent 72%)",
          filter: "blur(24px)",
        }}
      />
      <div
        className="crm-splash-orb absolute -bottom-32 -right-24 w-[460px] h-[460px] rounded-full pointer-events-none"
        style={{
          background:
            "radial-gradient(circle, rgba(74,109,124,0.20) 0%, rgba(98,146,158,0.06) 48%, transparent 74%)",
          filter: "blur(28px)",
          animationDelay: "0.7s",
        }}
      />
      <div
        className="crm-splash-orb absolute -bottom-28 -left-24 w-[400px] h-[400px] rounded-full pointer-events-none"
        style={{
          background:
            "radial-gradient(circle, rgba(245,158,11,0.16) 0%, transparent 70%)",
          filter: "blur(28px)",
          animationDelay: "1.2s",
        }}
      />

      {/* Minimal hairline corner accents */}
      <div className="crm-splash-corner absolute top-6 left-6 w-8 h-8 border-t border-l border-[#D97706]/45 rounded-tl-sm pointer-events-none" />
      <div className="crm-splash-corner absolute top-6 right-6 w-8 h-8 border-t border-r border-[#4A6D7C]/35 rounded-tr-sm pointer-events-none" />
      <div className="crm-splash-corner absolute bottom-6 left-6 w-8 h-8 border-b border-l border-[#4A6D7C]/35 rounded-bl-sm pointer-events-none" />
      <div className="crm-splash-corner absolute bottom-6 right-6 w-8 h-8 border-b border-r border-[#D97706]/45 rounded-br-sm pointer-events-none" />
    </>
  );
}

function SkillyardsLogoStage({ animateRings = true }) {
  return (
    <>
      <div className="relative flex items-center justify-center mb-6">
        {animateRings && (
          <>
            <span
              aria-hidden="true"
              className="crm-splash-ring-1 absolute w-56 h-56 sm:w-64 sm:h-64 rounded-full border border-[#D97706]/30 pointer-events-none"
            />
            <span
              aria-hidden="true"
              className="crm-splash-ring-2 absolute w-56 h-56 sm:w-64 sm:h-64 rounded-full border border-[#4A6D7C]/25 pointer-events-none"
            />
          </>
        )}

        {/* Soft glass halo card holding the Skillyards SVG emblem */}
        <div className="crm-splash-logo-in relative overflow-hidden rounded-3xl px-8 py-6 sm:px-10 sm:py-7 bg-white/75 border border-[#D97706]/25 backdrop-blur-md shadow-[0_20px_50px_-14px_rgba(71,86,87,0.18),0_0_0_1px_rgba(255,255,255,0.85)_inset]">
          <img
            src="/logo/logo-light.svg"
            alt="Skillyards"
            className="h-10 sm:h-12 md:h-14 w-auto object-contain relative z-10"
          />
          <span
            aria-hidden="true"
            className="crm-splash-sheen absolute inset-y-0 left-0 w-1/2 z-20 pointer-events-none"
            style={{
              background:
                "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.85) 50%, transparent 100%)",
            }}
          />
        </div>
      </div>

      {/* Eyebrow tagline */}
      <div className="crm-splash-text-up flex items-center gap-2.5 text-[10.5px] sm:text-xs font-bold uppercase tracking-[0.18em] text-[#4A6D7C] mb-7">
        <span className="h-[1px] w-6 bg-gradient-to-r from-transparent to-[#D97706]/70" />
        <span>Sales CRM • Command Center</span>
        <span className="h-[1px] w-6 bg-gradient-to-l from-transparent to-[#D97706]/70" />
      </div>
    </>
  );
}

/**
 * Full-screen branded loader & access fallback shown while AuthProvider verifies CRM session.
 */
export function CrmAccessFallback({ error = null, onRetry }) {
  return (
    <main
      role="status"
      aria-live="polite"
      aria-label={error ? "Skillyards CRM access status" : "Loading Skillyards Sales CRM"}
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-center overflow-hidden select-none p-6"
      style={{
        background:
          "radial-gradient(125% 100% at 50% 25%, #FFFDF9 0%, #F7ECDC 42%, #EEDCC3 78%, #E2C9A6 100%)",
      }}
    >
      <SplashBackdrop />

      <div className="relative z-10 flex flex-col items-center text-center max-w-md w-full px-4">
        <SkillyardsLogoStage animateRings={!error} />

        {!error ? (
          <div className="w-56 sm:w-64">
            <div className="relative h-[3px] w-full rounded-full bg-[#475657]/15 overflow-visible">
              <div className="absolute inset-0 rounded-full overflow-hidden">
                <div
                  className="crm-splash-progress-fill h-full w-full rounded-full"
                  style={{
                    background:
                      "linear-gradient(90deg, #4A6D7C 0%, #62929E 35%, #D97706 78%, #F59E0B 100%)",
                  }}
                />
              </div>
              <span
                aria-hidden="true"
                className="crm-splash-progress-bead absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[#F59E0B] shadow-[0_0_12px_3px_rgba(217,119,6,0.55)] pointer-events-none"
              />
            </div>

            <div className="mt-3.5 flex items-center justify-center gap-2 text-[11px] font-medium text-[#5A6E71] tracking-wide">
              <span className="w-1.5 h-1.5 rounded-full bg-[#D97706] animate-pulse" />
              <span>Checking access…</span>
            </div>
          </div>
        ) : (
          <div className="w-full bg-white/80 backdrop-blur-md border border-[#D97706]/25 rounded-2xl px-6 py-5 shadow-lg space-y-4">
            <p className="text-sm font-semibold text-[#1C2527]">{error}</p>
            {onRetry && (
              <button
                type="button"
                className="crm-btn-primary !py-2 !px-5 text-xs"
                onClick={onRetry}
              >
                Retry
              </button>
            )}
          </div>
        )}
      </div>
    </main>
  );
}

export function CrmSplashScreen({ onRevealStart, onComplete }) {
  const [phase, setPhase] = useState("idle"); // "idle" | "playing" | "exiting" | "done"
  const [statusText, setStatusText] = useState(STATUS_STAGES[0].text);
  const finishedRef = useRef(false);
  const timersRef = useRef([]);

  const clearTimers = () => {
    timersRef.current.forEach((id) => clearTimeout(id));
    timersRef.current = [];
  };

  const finalizeSplash = useCallback(
    (skipImmediately = false) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      clearTimers();

      if (typeof document !== "undefined") {
        document.documentElement.classList.remove("crm-splash-pending");
      }

      if (skipImmediately) {
        onRevealStart?.();
        setPhase("done");
        onComplete?.();
        return;
      }

      setPhase("exiting");
      onRevealStart?.();

      const doneId = setTimeout(() => {
        setPhase("done");
      }, SPLASH_TOTAL_MS - SPLASH_EXIT_START_MS);

      const revealDoneId = setTimeout(() => {
        onComplete?.();
      }, 860);
      timersRef.current.push(doneId, revealDoneId);
    },
    [onComplete, onRevealStart]
  );

  useEffect(() => {
    if (typeof window === "undefined") return;

    finishedRef.current = false;

    const prefersReduced =
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    setPhase("playing");
    requestAnimationFrame(() => {
      document.documentElement.classList.remove("crm-splash-pending");
    });

    STATUS_STAGES.slice(1).forEach((stage) => {
      const id = setTimeout(() => {
        setStatusText(stage.text);
      }, stage.at);
      timersRef.current.push(id);
    });

    const exitId = setTimeout(
      () => {
        finalizeSplash(false);
      },
      prefersReduced ? 900 : SPLASH_EXIT_START_MS
    );
    timersRef.current.push(exitId);

    const handleKeyDown = (e) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
        finalizeSplash(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      clearTimers();
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [finalizeSplash]);

  if (phase === "idle" || phase === "done") return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading Skillyards Sales CRM"
      onClick={() => finalizeSplash(false)}
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center overflow-hidden select-none cursor-pointer ${
        phase === "exiting" ? "crm-splash-exit pointer-events-none" : ""
      }`}
      style={{
        background:
          "radial-gradient(125% 100% at 50% 25%, #FFFDF9 0%, #F7ECDC 42%, #EEDCC3 78%, #E2C9A6 100%)",
      }}
    >
      <SplashBackdrop />

      {/* Center focal stage */}
      <div className="relative flex flex-col items-center px-6">
        <SkillyardsLogoStage />

        {/* Luxury amber-to-teal progress bar */}
        <div className="w-56 sm:w-64">
          <div className="relative h-[3px] w-full rounded-full bg-[#475657]/15 overflow-visible">
            <div className="absolute inset-0 rounded-full overflow-hidden">
              <div
                className="crm-splash-progress-fill h-full w-full rounded-full"
                style={{
                  background:
                    "linear-gradient(90deg, #4A6D7C 0%, #62929E 35%, #D97706 78%, #F59E0B 100%)",
                }}
              />
            </div>
            <span
              aria-hidden="true"
              className="crm-splash-progress-bead absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[#F59E0B] shadow-[0_0_12px_3px_rgba(217,119,6,0.55)] pointer-events-none"
            />
          </div>

          <div className="mt-3.5 flex items-center justify-center gap-2 text-[11px] font-medium text-[#5A6E71] tracking-wide">
            <span className="w-1.5 h-1.5 rounded-full bg-[#D97706] animate-pulse" />
            <span key={statusText} className="transition-opacity duration-300">
              {statusText}
            </span>
          </div>
        </div>
      </div>

      {/* Subtle skip hint */}
      <span className="absolute bottom-6 text-[10px] font-medium tracking-[0.18em] uppercase text-[#5A6E71]/70">
        Click anywhere to skip
      </span>
    </div>
  );
}
