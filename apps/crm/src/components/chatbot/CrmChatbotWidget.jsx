"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Bot,
  Send,
  X,
  Sparkles,
  RotateCcw,
  ArrowUpRight,
  Copy,
  Check,
  MessageSquareText,
  ChevronDown,
} from "lucide-react";
import { crmApi } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { getPageContext } from "@/lib/chatbotEngine";

const STORAGE_KEY = "skillyards_crm_chatbot_messages_v1";

function createWelcomeMessage(userName, pageLabel) {
  return {
    id: "welcome-msg",
    role: "assistant",
    content: `Namaste ${userName || "Team"}! Main **SkillYards CRM Copilot** hoon.\nAap abhi **${pageLabel}** par hain. Mujhse leads, admissions, pending EMI, EOD relief ya WhatsApp pitch ke baare me kuch bhi pooch sakte hain.`,
    timestamp: new Date().toISOString(),
    source: "assistant",
    actions: [
      { label: "Leads Pipeline", href: "/leads" },
      { label: "Installments Desk", href: "/installments" },
    ],
  };
}

/**
 * Lightweight inline formatter supporting **bold** and `code` spans safely without raw HTML injection.
 */
function FormattedMessageText({ text = "" }) {
  const lines = String(text).split("\n");

  const renderInline = (line) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return parts.map((part, idx) => {
      if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
        return (
          <strong key={idx} className="font-bold text-[#1C2527]">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
        return (
          <code
            key={idx}
            className="px-1 py-0.5 rounded bg-[#FAF6EE] border border-[rgba(71,86,87,0.16)] font-mono text-[10.5px] text-[#B45309]"
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  return (
    <div className="space-y-1 text-xs leading-relaxed text-[#2E3E41]">
      {lines.map((line, i) =>
        line.trim() === "" ? (
          <div key={i} className="h-1" />
        ) : (
          <p key={i} className="break-words">
            {renderInline(line)}
          </p>
        )
      )}
    </div>
  );
}

export function CrmChatbotWidget() {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const { user } = useAuth();

  const pageContext = useMemo(() => getPageContext(pathname), [pathname]);

  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [interactionId, setInteractionId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [hasUnread, setHasUnread] = useState(true);

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  // Restore conversation from sessionStorage on mount
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
          setHasUnread(false);
          return;
        }
      }
    } catch (_) {}
    setMessages([createWelcomeMessage(user?.name?.split(" ")[0], pageContext.label)]);
  }, []);

  // Sync messages to sessionStorage
  useEffect(() => {
    if (messages.length > 0) {
      try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-30)));
      } catch (_) {}
    }
  }, [messages]);

  // Auto-scroll to bottom when messages change or widget opens
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
      setTimeout(() => inputRef.current?.focus(), 120);
    }
  }, [messages, isOpen, isLoading]);

  // Close with Escape when open
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  const handleToggle = () => {
    setIsOpen((prev) => {
      const next = !prev;
      if (next) setHasUnread(false);
      return next;
    });
  };

  const handleResetChat = () => {
    const fresh = [createWelcomeMessage(user?.name?.split(" ")[0], pageContext.label)];
    setMessages(fresh);
    setInteractionId(null);
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch (_) {}
  };

  const handleCopyText = (id, text) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleSend = async (customText) => {
    const text = (typeof customText === "string" ? customText : input).trim();
    if (!text || isLoading) return;

    const userMsg = {
      id: `user-${Date.now()}`,
      role: "user",
      content: text,
      timestamp: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (typeof customText !== "string") {
      setInput("");
    }
    setIsLoading(true);

    try {
      const res = await crmApi.askChatbot({
        message: text,
        pathname,
        previousInteractionId: interactionId,
      });

      if (res?.interactionId) {
        setInteractionId(res.interactionId);
      }

      const botMsg = {
        id: `bot-${Date.now()}`,
        role: "assistant",
        content: res?.reply || "I am ready to help with your CRM workflow.",
        actions: Array.isArray(res?.actions) ? res.actions : [],
        suggestions: Array.isArray(res?.suggestions) ? res.suggestions : [],
        copyText: res?.copyText || null,
        source: res?.source || "assistant",
        timestamp: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, botMsg]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-err-${Date.now()}`,
          role: "assistant",
          content: "Kuch technical issue aa gaya, kripya dubara try karein.",
          timestamp: new Date().toISOString(),
          source: "assistant",
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleNavigate = (href) => {
    router.push(href);
  };

  const lastSuggestions = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === "assistant" && messages[i].suggestions?.length) {
        return messages[i].suggestions;
      }
    }
    return pageContext.prompts;
  }, [messages, pageContext]);

  const isInboxPage = pathname === "/inbox";

  return (
    <>
      {/* =========================================================================
          CHATBOT PANEL (Anchored above Bottom-Right Trigger Icon)
          ========================================================================= */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="SkillYards CRM Copilot Chatbot"
          className={`fixed ${
            isInboxPage ? "bottom-36 lg:bottom-20" : "bottom-20"
          } right-4 sm:right-6 z-50 w-[calc(100vw-2rem)] sm:w-[395px] h-[520px] max-h-[calc(100dvh-6.5rem)] rounded-2xl bg-[#FAF6EE] border border-[rgba(217,119,6,0.35)] shadow-[0_24px_60px_-12px_rgba(12,19,22,0.45)] flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200`}
        >
          {/* Header */}
          <div className="bg-[#0c1316] px-4 py-3 text-white flex items-center justify-between border-b border-[rgba(217,119,6,0.28)] shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#F59E0B] to-[#B45309] flex items-center justify-center text-white shadow-sm shrink-0">
                <Bot className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-xs sm:text-sm font-bold tracking-wide truncate">
                    SkillYards CRM Copilot
                  </h3>
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#25D366]/20 text-[#25D366] text-[9.5px] font-bold">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#25D366] animate-pulse" />
                    Online
                  </span>
                </div>
                <p className="text-[10.5px] text-[#9EB0B4] truncate">
                  Viewing: {pageContext.label}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleResetChat}
                title="Reset conversation"
                aria-label="Reset conversation"
                className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/15 text-[#9EB0B4] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Minimize chatbot"
                aria-label="Minimize chatbot"
                className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/15 text-[#9EB0B4] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages List */}
          <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3 bg-[radial-gradient(120%_100%_at_50%_0%,#FFFDF9_0%,#FAF6EE_60%,#F4ECDF_100%)]">
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={msg.id}
                  className={`flex items-end gap-2 ${isUser ? "justify-end" : "justify-start"}`}
                >
                  {!isUser && (
                    <div className="w-6 h-6 rounded-lg bg-[#0c1316] text-[#F59E0B] flex items-center justify-center shrink-0 mb-0.5 shadow-xs">
                      <Sparkles className="w-3.5 h-3.5" />
                    </div>
                  )}

                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 shadow-xs ${
                      isUser
                        ? "bg-[#0c1316] text-white rounded-br-xs border border-[rgba(217,119,6,0.3)]"
                        : "bg-white text-[#1C2527] rounded-bl-xs border border-[rgba(71,86,87,0.16)]"
                    }`}
                  >
                    {isUser ? (
                      <p className="text-xs leading-relaxed whitespace-pre-wrap break-words">
                        {msg.content}
                      </p>
                    ) : (
                      <>
                        <FormattedMessageText text={msg.content} />

                        {/* Optional Copy Pitch Script Button */}
                        {msg.copyText && (
                          <button
                            type="button"
                            onClick={() => handleCopyText(msg.id, msg.copyText)}
                            className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#25D366]/10 hover:bg-[#25D366]/20 border border-[#25D366]/35 text-[#128C7E] text-[10.5px] font-bold transition-colors cursor-pointer"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="w-3 h-3" />
                                <span>Copied Pitch</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy WhatsApp Script</span>
                              </>
                            )}
                          </button>
                        )}

                        {/* Quick Route Navigation Action Buttons */}
                        {msg.actions && msg.actions.length > 0 && (
                          <div className="mt-2.5 pt-2 border-t border-[rgba(71,86,87,0.1)] flex flex-wrap gap-1.5">
                            {msg.actions.map((act) => (
                              <button
                                key={act.href}
                                type="button"
                                onClick={() => handleNavigate(act.href)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#FAF6EE] hover:bg-[#F5E8D6] border border-[rgba(217,119,6,0.3)] text-[10.5px] font-bold text-[#B45309] transition-colors cursor-pointer"
                              >
                                <span>{act.label}</span>
                                <ArrowUpRight className="w-3 h-3" />
                              </button>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}

            {isLoading && (
              <div className="flex items-end gap-2 justify-start">
                <div className="w-6 h-6 rounded-lg bg-[#0c1316] text-[#F59E0B] flex items-center justify-center shrink-0">
                  <Sparkles className="w-3.5 h-3.5 animate-spin" />
                </div>
                <div className="px-3.5 py-2.5 rounded-2xl rounded-bl-xs bg-white border border-[rgba(71,86,87,0.16)] shadow-xs flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#D97706] animate-bounce [animation-delay:0ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#D97706] animate-bounce [animation-delay:150ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#D97706] animate-bounce [animation-delay:300ms]" />
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Quick Prompt Chips */}
          <div className="px-3 py-2 bg-[#FAF6EE] border-t border-[rgba(71,86,87,0.14)] flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
            {lastSuggestions.map((promptText, idx) => (
              <button
                key={idx}
                type="button"
                disabled={isLoading}
                onClick={() => handleSend(promptText)}
                className="px-2.5 py-1 rounded-full bg-white hover:bg-[#F4ECDF] border border-[rgba(217,119,6,0.28)] text-[10.5px] font-semibold text-[#1C2527] whitespace-nowrap transition-colors shrink-0 cursor-pointer shadow-2xs"
              >
                {promptText}
              </button>
            ))}
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="p-2.5 bg-white border-t border-[rgba(71,86,87,0.16)] flex items-center gap-2 shrink-0"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask CRM Copilot anything..."
              disabled={isLoading}
              className="flex-1 px-3 py-2 rounded-xl bg-[#FAF6EE] border border-[rgba(71,86,87,0.2)] text-xs text-[#1C2527] placeholder-[#7E9396] focus:outline-none focus:ring-2 focus:ring-[#D97706]/50 focus:bg-white transition-all"
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              aria-label="Send message"
              className="h-9 w-9 rounded-xl bg-gradient-to-br from-[#F59E0B] to-[#B45309] hover:from-[#FBBF24] hover:to-[#D97706] disabled:opacity-45 text-white flex items-center justify-center shadow-sm transition-all cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* =========================================================================
          FIXED BOTTOM-RIGHT FLOATING CHATBOT TRIGGER ICON
          ========================================================================= */}
      <button
        type="button"
        onClick={handleToggle}
        aria-label={isOpen ? "Close CRM Chatbot" : "Open CRM Chatbot"}
        title={isOpen ? "Close CRM Copilot" : "Ask SkillYards CRM Copilot"}
        className={`fixed ${
          isInboxPage ? "bottom-20 lg:bottom-5" : "bottom-5"
        } right-4 sm:right-6 z-50 group flex items-center gap-2.5 rounded-full bg-gradient-to-br from-[#0c1316] via-[#182428] to-[#0c1316] text-white border border-[#D97706]/50 shadow-[0_12px_30px_-6px_rgba(12,19,22,0.55)] hover:shadow-[0_16px_35px_-6px_rgba(217,119,6,0.45)] hover:border-[#F59E0B] p-3.5 sm:px-4 sm:py-3 transition-all duration-200 active:scale-95 cursor-pointer print:hidden`}
      >
        <div className="relative flex items-center justify-center">
          {isOpen ? (
            <X className="w-5 h-5 text-[#F59E0B] transition-transform duration-200" />
          ) : (
            <MessageSquareText className="w-5 h-5 text-[#F59E0B] group-hover:scale-110 transition-transform duration-200" />
          )}
          {!isOpen && hasUnread && (
            <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#25D366] opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#25D366] border border-[#0c1316]" />
            </span>
          )}
        </div>
        <span className="hidden sm:inline text-xs font-bold tracking-wide text-[#FAF6EE]">
          {isOpen ? "Close" : "CRM AI"}
        </span>
      </button>
    </>
  );
}

export default CrmChatbotWidget;
