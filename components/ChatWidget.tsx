"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { EmergencyTakeover } from "@/components/emergency/EmergencyTakeover";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bot, ExternalLink, MessageCircle, PhoneCall, Send, Sparkles, X } from "lucide-react";
import { SaarthiTaskCard } from "@/components/SaarthiTaskCard";
import { useLang } from "@/lib/i18n";
import { loadConsentPrefs, saveConsentPrefs } from "@/lib/assistant/memoryStore";
import { loadDangerModel } from "@/lib/assistant/triageModel";
import { isDangerNow } from "@/lib/assistant/urgentHelp";
import { regexSelfHarmHit } from "@/lib/symptomEngine";
import type { AssistantTask, ConversationState, StructuredAssistantResponse } from "@/lib/assistant/types";

interface WidgetMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  links?: Array<{ href: string; labelEn: string; labelHi: string }>;
  suggestions?: string[];
  task?: AssistantTask;
  urgency?: "routine" | "urgent" | "emergency";
  isSelfHarm?: boolean;
  source?: "gemini" | "rules";
}

const SESSION_KEY = "sehat_v1_widget_chat";
// Hidden on the full chat page, and on emergency screens so nothing covers the big buttons.
const HIDDEN_ON = ["/assistant", "/emergency"];

function newId() {
  return Math.random().toString(36).slice(2, 10);
}

/**
 * Floating "Saarthi" AI chat bubble shown on every page (except the full /assistant page).
 * Small talk, app guidance and symptom triage through /api/chat; emergency banners only when
 * the safety engine says so. Conversation lives in sessionStorage for this tab only.
 */
export function ChatWidget() {
  const pathname = usePathname() ?? "/";
  const { lang } = useLang();
  const hi = lang === "hi";
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<WidgetMessage[]>([]);
  const [state, setState] = useState<ConversationState | undefined>(undefined);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  // Only the reply that just arrived may open a page; restored messages never do.
  const [liveTaskId, setLiveTaskId] = useState<string | null>(null);
  const [smart, setSmart] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  // Restore session + consent
  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { messages: WidgetMessage[]; state?: ConversationState };
        setMessages(parsed.messages ?? []);
        setState(parsed.state);
      }
    } catch {
      /* ignore */
    }
    setSmart(loadConsentPrefs().prefs.cloudAiConsent);
  }, []);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(SESSION_KEY, JSON.stringify({ messages: messages.slice(-30), state }));
    } catch {
      /* ignore */
    }
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, state]);

  useEffect(() => {
    if (!open) return;
    void loadDangerModel(); // ready before the first message is typed
    setTimeout(() => inputRef.current?.focus(), 50);
  }, [open]);

  // Esc closes
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const toggleSmart = () => {
    const current = loadConsentPrefs().prefs;
    const res = saveConsentPrefs({ ...current, cloudAiConsent: !smart, sendHistoryToCloudConsent: !smart ? current.sendHistoryToCloudConsent : false });
    setSmart(res.prefs.cloudAiConsent);
  };

  // Danger sign in the reply? Show the full-screen emergency steps at once.
  const [takeover, setTakeover] = useState<{ text: string; selfHarm: boolean } | null>(null);

  const send = useCallback(
    async (text: string) => {
      const message = text.trim();
      if (!message || busy) return;
      const userMsg: WidgetMessage = { id: newId(), role: "user", text: message };
      setMessages((prev) => [...prev, userMsg]);
      setInput("");
      setLiveTaskId(null);
      setBusy(true);
      // Danger is checked on the phone first, so 108 shows even with slow or no internet.
      const selfHarm = Boolean(regexSelfHarmHit(message));
      const openedNow = selfHarm || isDangerNow(message);
      if (openedNow) setTakeover({ text: message, selfHarm });
      try {
        const prefs = loadConsentPrefs().prefs;
        const history = messages.slice(-8).map((m) => ({ role: m.role, text: m.text }));
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message,
            uiLang: lang,
            cloudAiConsent: prefs.cloudAiConsent,
            // The widget keeps a short in-tab history; it is only sent to the cloud AI with Smart replies on.
            sendHistoryToCloudConsent: prefs.cloudAiConsent,
            history,
            state,
          }),
        });
        const data = (await res.json()) as StructuredAssistantResponse & { error?: string };
        if (!res.ok || data.error) throw new Error(data.error || "Request failed");
        const parts = [data.reply, data.followUpQuestion && !data.reply.includes(data.followUpQuestion) ? data.followUpQuestion : ""]
          .filter(Boolean)
          .join("\n\n");
        const extraSteps = data.urgency !== "routine" && data.nextSteps?.length ? `\n\n• ${data.nextSteps.slice(0, 3).join("\n• ")}` : "";
        const replyId = newId();
        setLiveTaskId(data.task ? replyId : null);
        setMessages((prev) => [
          ...prev,
          {
            id: replyId,
            role: "assistant",
            text: parts + extraSteps,
            task: data.task,
            links: data.links,
            suggestions: data.suggestions,
            urgency: data.urgency,
            isSelfHarm: data.isSelfHarm,
            source: data.source,
          },
        ]);
        setState(data.state);
        if (data.urgency === "emergency" && (!openedNow || Boolean(data.isSelfHarm) !== selfHarm)) {
          setTakeover({ text: message, selfHarm: Boolean(data.isSelfHarm) });
        }
      } catch (e) {
        setMessages((prev) => [
          ...prev,
          {
            id: newId(),
            role: "assistant",
            text: hi
              ? "माफ़ कीजिए, अभी जवाब नहीं आ पाया। कृपया दोबारा कोशिश करें।"
              : e instanceof Error && /Too many/.test(e.message)
                ? "You're sending messages quickly. Please wait a minute and try again."
                : "Sorry, I couldn't reply just now. Please try again.",
          },
        ]);
      } finally {
        setBusy(false);
      }
    },
    [busy, hi, lang, messages, state]
  );

  const reset = () => {
    setMessages([]);
    setState(undefined);
  };

  if (HIDDEN_ON.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return null;

  const starters = hi
    ? ["AIIMS भोपाल में डायबिटीज का इलाज कराना है", "घुटने के ऑपरेशन का खर्च?", "मुझे 2 दिन से बुखार है", "AIIMS और हमीदिया की तुलना करो"]
    : ["Mujhe diabetes hai, AIIMS Bhopal me ilaaj karana hai", "Knee replacement ka kharcha?", "I've had a fever for 2 days", "Compare AIIMS and Hamidia"];

  return (
    <>
      <EmergencyTakeover
        open={Boolean(takeover)}
        lang={hi ? "hi" : "en"}
        userText={takeover?.text ?? ""}
        selfHarm={takeover?.selfHarm ?? false}
        onClose={() => setTakeover(null)}
      />
      {!open && (
        <button
          ref={buttonRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-label={hi ? "सारथी AI से बात करें" : "Chat with Saarthi AI"}
          data-chat-launcher
          className="fixed bottom-5 right-4 z-40 inline-flex h-14 items-center gap-2 rounded-full bg-brand-700 px-4 text-sm font-bold text-white shadow-lg shadow-brand-900/20 transition hover:bg-brand-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-300 md:bottom-6 md:right-6"
        >
          <MessageCircle className="h-6 w-6" aria-hidden />
          <span className="hidden sm:inline">{hi ? "सारथी से पूछें" : "Ask Saarthi"}</span>
        </button>
      )}

      {open && (
        <section
          role="dialog"
          aria-modal="false"
          aria-label={hi ? "सारथी AI चैट" : "Saarthi AI chat"}
          className="fixed inset-x-2 bottom-20 z-50 flex max-h-[min(70vh,600px)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:inset-x-auto sm:right-4 sm:w-[380px] md:bottom-6 md:right-6"
        >
          {/* Header */}
          <header className="flex items-center justify-between gap-2 bg-night px-4 py-3 text-white">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-500/20">
                <Bot className="h-5 w-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold leading-tight">Saarthi AI</p>
                <p className="truncate text-2xs text-brand-100">
                  {hi ? "बात करें, पूछें, रास्ता पाएं · डॉक्टर नहीं" : "Chat, ask, get guided · not a doctor"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <Link
                href="/assistant"
                onClick={() => setOpen(false)}
                className="rounded-lg p-2 text-brand-100 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                aria-label={hi ? "पूरा Health Check खोलें" : "Open full Health Check"}
                title={hi ? "पूरा Health Check" : "Full Health Check"}
              >
                <ExternalLink className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setTimeout(() => buttonRef.current?.focus(), 0);
                }}
                className="rounded-lg p-2 text-brand-100 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                aria-label={hi ? "चैट बंद करें" : "Close chat"}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </header>

          {/* Smart replies toggle */}
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-brand-50/60 px-4 py-2 text-2xs text-slate-700">
            <span className="flex min-w-0 items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-brand-700" aria-hidden />
              <span className="truncate">
                {smart
                  ? hi
                    ? "स्मार्ट जवाब चालू (Google Gemini, नंबर/ईमेल हटाकर)"
                    : "Smart replies on (Google Gemini, numbers/emails removed)"
                  : hi
                    ? "स्मार्ट जवाब बंद · सब कुछ ऑफ़लाइन नियमों से"
                    : "Smart replies off · answers from on-device rules"}
              </span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={smart}
              onClick={toggleSmart}
              className={`relative h-5 w-9 shrink-0 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700 ${smart ? "bg-brand-700" : "bg-slate-300"}`}
              aria-label={hi ? "स्मार्ट जवाब" : "Smart replies"}
            >
              <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition ${smart ? "left-[18px]" : "left-0.5"}`} />
            </button>
          </div>

          {/* Messages */}
          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-3 py-3" aria-live="polite">
            {messages.length === 0 && (
              <div className="space-y-3">
                <div className="rounded-2xl rounded-tl-sm bg-slate-100 px-3 py-2 text-sm text-slate-800">
                  {hi
                    ? "नमस्ते! मैं सारथी हूँ 👋 आप मुझसे आराम से बात कर सकते हैं, सेहत के बारे में पूछ सकते हैं, या ऐप में कुछ ढूँढने में मदद ले सकते हैं।"
                    : "Hi! I'm Saarthi 👋 Chat with me about anything, ask a health question, or let me show you around the app."}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {starters.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => send(s)}
                      className="rounded-full border border-brand-200 bg-white px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m, idx) => {
              const isLast = idx === messages.length - 1;
              if (m.role === "user") {
                return (
                  <div key={m.id} className="flex justify-end">
                    <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-tr-sm bg-brand-700 px-3 py-2 text-sm text-white">
                      {m.text}
                    </p>
                  </div>
                );
              }
              const danger = m.urgency === "emergency";
              return (
                <div key={m.id} className="space-y-1.5">
                  {danger && (
                    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">
                      <PhoneCall className="h-4 w-4" aria-hidden />
                      {m.isSelfHarm ? (
                        <a href="tel:14416" className="underline">
                          {hi ? "Tele-MANAS 14416 पर कॉल करें" : "Call Tele-MANAS 14416"}
                        </a>
                      ) : null}
                      <a href="tel:108" className="underline">108</a>
                      <a href="tel:112" className="underline">112</a>
                    </div>
                  )}
                  <p
                    className={`max-w-[90%] whitespace-pre-wrap rounded-2xl rounded-tl-sm px-3 py-2 text-sm ${
                      danger ? "bg-red-50 text-red-900 ring-1 ring-red-200" : "bg-slate-100 text-slate-800"
                    }`}
                  >
                    {m.text}
                  </p>
                  {m.task && (
                    <SaarthiTaskCard
                      task={m.task}
                      hi={hi}
                      live={open && m.id === liveTaskId}
                      onOpen={() => {
                        setLiveTaskId(null);
                        setOpen(false);
                      }}
                    />
                  )}
                  {m.links && m.links.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {m.links.map((l) => (
                        <Link
                          key={l.href}
                          href={l.href}
                          onClick={() => setOpen(false)}
                          className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700"
                        >
                          {hi ? l.labelHi : l.labelEn} →
                        </Link>
                      ))}
                    </div>
                  )}
                  {isLast && m.suggestions && m.suggestions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {m.suggestions.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => send(s)}
                          className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 hover:border-brand-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            {busy && (
              <div className="flex items-center gap-1 px-1 text-slate-400" aria-label={hi ? "जवाब लिखा जा रहा है" : "Saarthi is typing"}>
                <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.2s]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.1s]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400" />
              </div>
            )}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
            className="flex items-end gap-2 border-t border-slate-200 p-2"
          >
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value.slice(0, 1200))}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send(input);
                }
              }}
              rows={1}
              placeholder={hi ? "कुछ भी लिखें…" : "Type anything…"}
              aria-label={hi ? "संदेश" : "Message"}
              className="max-h-28 min-h-[44px] flex-1 resize-none rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-200"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label={hi ? "भेजें" : "Send"}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-700 text-white hover:bg-brand-800 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={reset}
              className="border-t border-slate-100 py-1.5 text-2xs font-semibold text-slate-500 hover:text-slate-800"
            >
              {hi ? "नई बातचीत शुरू करें" : "Start a new chat"}
            </button>
          )}
        </section>
      )}
    </>
  );
}
