"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Ambulance,
  ArrowRight,
  BookOpen,
  Bot,
  Building2,
  Cpu,
  HeartHandshake,
  HelpCircle,
  IndianRupee,
  Languages,
  MessageCircleQuestion,
  Mic,
  PhoneCall,
  Send,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Trash2,
  User,
} from "lucide-react";
import { SaarthiTaskCard } from "@/components/SaarthiTaskCard";
import { useLang } from "@/lib/i18n";
import { analyzeConversation, regexSelfHarmHit, type UrgencyLevel } from "@/lib/symptomEngine";
import { loadDangerModel } from "@/lib/assistant/triageModel";
import { isDangerNow } from "@/lib/assistant/urgentHelp";
import { planConversationTurn } from "@/lib/assistant/conversationManager";
import { buildRuleFallbackResponse } from "@/lib/assistant/fallbackResponder";
import { getAssistantExtraStrings } from "@/lib/assistant/assistantI18n";
import {
  deleteAllAssistantData,
  deleteSavedMemory,
  getDefaultConsentPrefs,
  inspectSavedMemory,
  loadConsentPrefs,
  loadSavedConversation,
  saveConsentPrefs,
  saveConversationSnapshot,
  type MemoryInspection,
} from "@/lib/assistant/memoryStore";
import type {
  AssistantConsentPrefs,
  ConversationState,
  ConversationTurn,
  StructuredAssistantResponse,
} from "@/lib/assistant/types";
import AssistantMemoryDrawer from "@/components/AssistantMemoryDrawer";
import { EmergencyTakeover } from "@/components/emergency/EmergencyTakeover";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  /** Original user/assistant message text preserved verbatim. */
  text: string;
  data?: StructuredAssistantResponse;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

const URGENCY_STYLES: Record<UrgencyLevel, string> = {
  routine: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  urgent: "bg-amber-50 text-amber-900 ring-amber-200",
  emergency: "bg-red-100 text-red-800 ring-red-300",
};

function AssistantContent() {
  const { lang, t } = useLang();
  const ap = t.assistantPage;
  const extra = getAssistantExtraStrings(lang);
  const searchParams = useSearchParams();
  const qParam = searchParams.get("q");

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversationState, setConversationState] = useState<
    ConversationState | undefined
  >(undefined);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Separate explicit consent controls (disabled by default)
  const [prefs, setPrefs] = useState<AssistantConsentPrefs>(
    getDefaultConsentPrefs
  );
  const [storageAvailable, setStorageAvailable] = useState(true);
  const [inspection, setInspection] = useState<MemoryInspection>({
    storageAvailable: true,
    hasStoredData: false,
    turnCount: 0,
    symptoms: [],
    bodyLocations: [],
    turnsPreview: [],
  });
  const [hydrated, setHydrated] = useState(false);

  const refreshInspection = useCallback(() => {
    setInspection(inspectSavedMemory());
  }, []);

  // Hydrate consent preferences & opt-in local memory on mount
  useEffect(() => {
    const loadedPrefs = loadConsentPrefs();
    setPrefs(loadedPrefs.prefs);
    setStorageAvailable(loadedPrefs.storageAvailable);

    if (loadedPrefs.prefs.localMemoryConsent) {
      const saved = loadSavedConversation();
      if (saved.memory && saved.memory.turns.length > 0) {
        setMessages(
          saved.memory.turns.map((turn) => ({
            id: turn.id,
            role: turn.role,
            text: turn.originalText,
          }))
        );
        setConversationState(saved.memory.state);
      }
    }
    setInspection(inspectSavedMemory());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (qParam) {
      setInput(qParam);
      // Danger typed in the home search box: open the 108 screen without waiting for Send.
      const selfHarm = Boolean(regexSelfHarmHit(qParam));
      if (selfHarm || isDangerNow(qParam)) setTakeover({ text: qParam, selfHarm });
      // The rules are instant. Our own model may see danger they missed, a moment later.
      else void loadDangerModel().then(() => { if (isDangerNow(qParam)) setTakeover({ text: qParam, selfHarm: false }); });
    } else void loadDangerModel();
  }, [qParam]);

  // Progressive Web Speech API support
  const [speechSupported, setSpeechSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const activeTurnIdRef = useRef<string | null>(null);

  useEffect(() => {
    const w = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    setSpeechSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  // Persist minimal memory only after hydration and only when localMemoryConsent === true
  const persistMessagesIfConsented = useCallback(
    (
      nextMessages: ChatMessage[],
      nextState: ConversationState | undefined,
      activePrefs: AssistantConsentPrefs
    ) => {
      if (!activePrefs.localMemoryConsent) return;
      const turns: ConversationTurn[] = nextMessages.map((m) => ({
        id: m.id,
        role: m.role,
        originalText: m.text,
        replyLang: m.data?.replyLang,
        timestamp: new Date().toISOString(),
      }));
      const res = saveConversationSnapshot(turns, nextState, activePrefs);
      setStorageAvailable(res.storageAvailable);
      refreshInspection();
    },
    [refreshInspection]
  );

  const handleToggleLocalMemory = (enabled: boolean) => {
    const res = saveConsentPrefs({
      ...prefs,
      localMemoryConsent: enabled,
    });
    setPrefs(res.prefs);
    setStorageAvailable(res.storageAvailable);
    if (enabled && hydrated) {
      persistMessagesIfConsented(messages, conversationState, res.prefs);
    } else if (!enabled) {
      deleteSavedMemory();
      refreshInspection();
    }
  };

  const handleToggleCloudAi = (enabled: boolean) => {
    const res = saveConsentPrefs({
      ...prefs,
      cloudAiConsent: enabled,
      sendHistoryToCloudConsent: enabled ? prefs.sendHistoryToCloudConsent : false,
    });
    setPrefs(res.prefs);
    setStorageAvailable(res.storageAvailable);
  };

  const handleToggleShareHistory = (enabled: boolean) => {
    const res = saveConsentPrefs({
      ...prefs,
      sendHistoryToCloudConsent: prefs.cloudAiConsent && enabled,
    });
    setPrefs(res.prefs);
    setStorageAvailable(res.storageAvailable);
  };

  const handleDeleteMemoryOnly = () => {
    deleteSavedMemory();
    refreshInspection();
  };

  const handleDisableAndWipeAll = () => {
    deleteAllAssistantData();
    setPrefs(getDefaultConsentPrefs());
    setMessages([]);
    setConversationState(undefined);
    refreshInspection();
  };

  // Danger sign in a new reply? Show the full-screen emergency steps at once.
  const [takeover, setTakeover] = useState<{ text: string; selfHarm: boolean } | null>(null);
  const openTakeoverIfDanger = (
    data: { urgency?: string; isSelfHarm?: boolean } | undefined,
    userText: string
  ) => {
    if (data?.urgency === "emergency") {
      setTakeover({ text: userText, selfHarm: Boolean(data.isSelfHarm) });
    }
  };

  // Only the reply that just arrived may open a page; restored messages never do.
  const [liveTaskId, setLiveTaskId] = useState<string | null>(null);

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || loading) return;

    setErrorMsg(null);
    setLiveTaskId(null);
    setInput("");

    const turnId = `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    activeTurnIdRef.current = turnId;
    const userMsg: ChatMessage = {
      id: turnId,
      role: "user",
      text,
    };
    const optimisticMessages = [...messages, userMsg];
    setMessages(optimisticMessages);
    setLoading(true);

    // Danger is checked on the phone first, so 108 shows even with slow or no internet.
    const selfHarm = Boolean(regexSelfHarmHit(text));
    const openedNow = selfHarm || isDangerNow(text);
    if (openedNow) setTakeover({ text, selfHarm });
    const openIfNew = (data: { urgency?: string; isSelfHarm?: boolean }) => {
      if (!openedNow || Boolean(data.isSelfHarm) !== selfHarm) openTakeoverIfDanger(data, text);
    };

    const priorUserTexts = messages
      .filter((m) => m.role === "user")
      .map((m) => m.text);

    // Only transmit bounded session history when explicit consent is granted
    const wireHistory =
      prefs.cloudAiConsent && prefs.sendHistoryToCloudConsent
        ? messages.slice(-4).map((m) => ({
            role: m.role,
            text: m.text.slice(0, 300),
          }))
        : [];

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          turnId,
          message: text,
          uiLang: lang,
          cloudAiConsent: prefs.cloudAiConsent,
          sendHistoryToCloudConsent: prefs.sendHistoryToCloudConsent,
          history: wireHistory,
          state: conversationState,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Request failed");
      }
      const data = json as StructuredAssistantResponse;
      // Ignore stale or out-of-order responses that don't match the active turn ID
      if (
        activeTurnIdRef.current !== turnId ||
        (data.turnId && data.turnId !== turnId)
      ) {
        return;
      }
      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: "assistant",
        text: data.reply,
        data,
      };
      const updatedMsgs = [...optimisticMessages, assistantMsg];
      setLiveTaskId(data.task ? assistantMsg.id : null);
      setMessages(updatedMsgs);
      setConversationState(data.state);
      openIfNew(data);
      persistMessagesIfConsented(updatedMsgs, data.state, prefs);
    } catch {
      if (activeTurnIdRef.current !== turnId) return;
      // Offline / network fallback: run the exact same multi-turn pipeline locally
      const safety = analyzeConversation(
        priorUserTexts,
        text,
        lang,
        undefined,
        conversationState?.facts,
        {
          preferredReplyLang: conversationState?.preferredReplyLang,
          lastQuestionTopic: conversationState?.lastQuestionTopic,
          priorStage: conversationState?.stage,
          priorOpenPromptKind: conversationState?.openPromptKind,
        }
      );
      const plan = planConversationTurn(safety, conversationState);
      const fallbackData = buildRuleFallbackResponse({
        safety,
        plan,
        fallbackReason: "offline",
      });
      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: "assistant",
        text: fallbackData.reply,
        data: { ...fallbackData, turnId },
      };
      const updatedMsgs = [...optimisticMessages, assistantMsg];
      setMessages(updatedMsgs);
      setConversationState(fallbackData.state);
      openIfNew(fallbackData);
      persistMessagesIfConsented(updatedMsgs, fallbackData.state, prefs);
    } finally {
      if (activeTurnIdRef.current === turnId) {
        setLoading(false);
      }
    }
  };

  const toggleVoiceInput = () => {
    if (!speechSupported) return;
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const w = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return;

    const rec = new Ctor();
    // hi-IN captures spoken Hindi & Hinglish cleanly; match active detected language or UI language
    const activeReplyLang = conversationState?.preferredReplyLang;
    rec.lang =
      activeReplyLang === "en"
        ? "en-IN"
        : activeReplyLang === "hi" || activeReplyLang === "hinglish" || lang === "hi"
        ? "hi-IN"
        : "en-IN";
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript ?? "";
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);

    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const handleClearChat = () => {
    activeTurnIdRef.current = null;
    setMessages([]);
    setConversationState(undefined);
    setErrorMsg(null);
    if (prefs.localMemoryConsent) {
      deleteSavedMemory();
      refreshInspection();
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-4 sm:space-y-5">
      <EmergencyTakeover
        open={Boolean(takeover)}
        lang={lang === "hi" ? "hi" : "en"}
        userText={takeover?.text ?? ""}
        selfHarm={takeover?.selfHarm ?? false}
        onClose={() => setTakeover(null)}
      />
      {/* Visible Disclaimer */}
      <div
        role="note"
        className="flex items-center gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900"
      >
        <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
        <span>{ap.disclaimer}</span>
      </div>

      {/* Header + Reply Language Mode */}
      <div className="flex flex-col gap-3 sm:rounded-2xl sm:border sm:border-slate-200/80 sm:bg-white sm:p-6">
        <div className="flex flex-row items-center justify-between gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {ap.title}
            </h1>
            <p className="mt-1 text-sm text-slate-600 max-sm:hidden">{ap.subtitle}</p>
          </div>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleClearChat}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{ap.clearChat}</span>
            </button>
          )}
        </div>

        {/* Automatic Language Detection Indicator (No manual reply-language buttons) */}
        <div className="hidden flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600 sm:flex">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Languages className="h-3.5 w-3.5 text-brand-700" />
            <span>{extra.autoLangBadge}</span>
          </span>
          {conversationState?.preferredReplyLang && (
            <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-2xs font-semibold text-brand-700 ring-1 ring-brand-200/70">
              {extra.replyLangBadges[conversationState.preferredReplyLang]}
            </span>
          )}
        </div>
      </div>

      {/* Consent-Gated Local Memory & Cloud AI Disclosure Bar */}
      <AssistantMemoryDrawer
        lang={lang}
        prefs={prefs}
        storageAvailable={storageAvailable}
        inspection={inspection}
        onToggleLocalMemory={handleToggleLocalMemory}
        onToggleCloudAi={handleToggleCloudAi}
        onToggleShareHistory={handleToggleShareHistory}
        onDeleteMemoryOnly={handleDeleteMemoryOnly}
        onDisableAndWipeAll={handleDisableAndWipeAll}
        onRefreshInspection={refreshInspection}
      />

      {/* Active Case Context Strip (only when clinical details have been captured) */}
      {conversationState &&
        conversationState.stage !== "casual" &&
        conversationState.summaryReportedFacts.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-brand-200/80 bg-brand-50/50 px-4 py-2.5 text-xs text-slate-700">
          <span className="font-bold text-brand-700">
            {extra.activeContextLabel}:
          </span>
          {conversationState.summaryReportedFacts.slice(0, 3).map((fact, idx) => (
            <span
              key={idx}
              className="rounded-full bg-white px-2.5 py-0.5 text-2xs font-medium text-slate-800 ring-1 ring-brand-200"
            >
              {fact}
            </span>
          ))}
        </div>
      )}

      {/* Chat Surface */}
      <div className="flex flex-col rounded-2xl border border-slate-200/80 bg-white">
        <div className="max-h-[560px] min-h-[340px] space-y-6 overflow-y-auto overscroll-contain p-4 sm:p-6">
          {/* Welcome Assistant Bubble */}
          <div className="flex items-start gap-3">
            <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-700 text-white sm:flex">
              <Bot className="h-5 w-5" />
            </div>
            <div className="min-w-0 space-y-4 rounded-2xl sm:max-w-[88%] rounded-tl-xs bg-slate-50 p-4 text-sm leading-relaxed text-slate-800 ring-1 ring-slate-200/70">
              <p>{ap.welcomeMsg}</p>

              {/* Suggested Prompt Chips (UI language + realistic Hinglish chips) */}
              <div className="flex flex-wrap gap-2.5 pt-1 max-sm:[&>button:nth-child(n+5)]:hidden">
                {[...ap.chips.slice(0, 2), ...extra.hinglishChips.slice(0, 4)].map(
                  (chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => sendMessage(chip)}
                      className="min-h-[42px] rounded-full border border-brand-200 bg-white px-4 py-2 text-left text-sm font-medium text-brand-700 transition-colors hover:bg-brand-50"
                    >
                      {chip}
                    </button>
                  )
                )}
              </div>
            </div>
          </div>

          {/* Conversation Messages */}
          {messages.map((msg) =>
            msg.role === "user" ? (
              <div key={msg.id} className="flex items-start justify-end gap-3">
                <div className="max-w-[82%] break-words rounded-2xl rounded-tr-xs bg-brand-700 px-4 py-3 text-sm leading-relaxed text-white shadow-xs">
                  {msg.text}
                </div>
                <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-200 text-slate-700 sm:flex">
                  <User className="h-4 w-4" />
                </div>
              </div>
            ) : (
              <div key={msg.id} className="flex items-start gap-3">
                <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-700 text-white sm:flex">
                  <Bot className="h-5 w-5" />
                </div>

                <div className="min-w-0 flex-1 space-y-4 sm:max-w-[90%]">
                  <div className="space-y-3 rounded-2xl rounded-tl-xs bg-slate-50 p-4 text-sm leading-relaxed text-slate-800 ring-1 ring-slate-200/80">
                    {/* Clinical Badges (only shown when giving guidance, general info, or urgent/emergency triage) */}
                    {msg.data &&
                      (msg.data.showClinicalCards ||
                        msg.data.urgency !== "routine") && (
                      <div className="flex flex-wrap items-center gap-2">
                        {msg.data.assistantAction !== "answer_general" && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ring-1 ${
                              URGENCY_STYLES[msg.data.urgency]
                            }`}
                          >
                            {msg.data.urgency === "emergency" && (
                              <ShieldAlert className="h-3.5 w-3.5" />
                            )}
                            {ap.urgencyLabels[msg.data.urgency]}
                          </span>
                        )}

                        <span className="inline-flex items-center rounded-full bg-brand-50 px-3 py-1 text-xs font-bold text-brand-700 ring-1 ring-brand-200">
                          {msg.data.specialty}
                        </span>

                        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-2xs font-semibold text-slate-600 ring-1 ring-slate-200">
                          {msg.data.assistantAction === "answer_general" ? (
                            extra.generalInfoBadge
                          ) : msg.data.assistantAction === "ask_followup" ? (
                            <>
                              <MessageCircleQuestion className="h-3 w-3 text-brand-700" />
                              {extra.questionBadge}
                            </>
                          ) : msg.data.assistantAction === "clarify_ambiguity" ? (
                            <>
                              <HelpCircle className="h-3 w-3 text-amber-600" />
                              {extra.clarifyBadge}
                            </>
                          ) : (
                            extra.guidanceBadge
                          )}
                        </span>

                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-2xs font-medium text-slate-600">
                          {extra.replyLangBadges[msg.data.replyLang]}
                        </span>
                      </div>
                    )}

                    {/* Main Message Body */}
                    <p className="whitespace-pre-line break-words">{msg.text}</p>

                    {msg.data?.task && (
                      <div className="max-w-md">
                        <SaarthiTaskCard task={msg.data.task} hi={lang === "hi"} live={msg.id === liveTaskId} />
                      </div>
                    )}
                    {msg.data && ((msg.data.links?.length ?? 0) > 0 || (msg.data.suggestions?.length ?? 0) > 0) && (
                      <div className="flex flex-wrap gap-2">
                        {msg.data.links?.map((l) => (
                          <Link
                            key={l.href}
                            href={l.href}
                            className="inline-flex min-h-[40px] items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50"
                          >
                            {lang === "hi" ? l.labelHi : l.labelEn} →
                          </Link>
                        ))}
                        {msg.data.suggestions?.map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => sendMessage(s)}
                            className="min-h-[40px] rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700 hover:border-brand-300"
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Subtle detected-language chip on lightweight conversational turns */}
                    {msg.data &&
                      !msg.data.showClinicalCards &&
                      msg.data.urgency === "routine" && (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-2xs text-slate-400">
                          <span>{extra.replyLangBadges[msg.data.replyLang]}</span>
                          <span>•</span>
                          <span>
                            {msg.data.source === "gemini"
                              ? ap.sourceLabels.gemini
                              : ap.sourceLabels.rules}
                          </span>
                        </div>
                      )}

                    {/* Single Follow-up Question Card only if not already embedded verbatim in reply */}
                    {msg.data?.followUpQuestion &&
                      (msg.data.assistantAction === "ask_followup" ||
                        msg.data.assistantAction === "clarify_ambiguity") &&
                      !msg.text.includes(msg.data.followUpQuestion) && (
                        <div className="rounded-xl border-l-4 border-brand-700 bg-brand-50/70 p-3 text-xs font-semibold text-slate-900">
                          {msg.data.followUpQuestion}
                        </div>
                      )}

                    {/* Reported Facts vs Unknowns & Assumptions (shown when navigation guidance is ready) */}
                    {msg.data &&
                      msg.data.assistantAction === "give_guidance" &&
                      (msg.data.reportedSummary.length > 0 ||
                        msg.data.unknownsAndAssumptions.length > 0) && (
                        <div className="grid gap-2.5 sm:grid-cols-2">
                          {msg.data.reportedSummary.length > 0 && (
                            <div className="rounded-xl bg-white p-3 ring-1 ring-brand-200/80">
                              <p className="text-2xs font-bold uppercase tracking-wider text-brand-700">
                                {extra.reportedFactsTitle}
                              </p>
                              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-700">
                                {msg.data.reportedSummary.map((item, i) => (
                                  <li key={i}>{item}</li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {msg.data.unknownsAndAssumptions.length > 0 && (
                            <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200/80">
                              <p className="text-2xs font-bold uppercase tracking-wider text-slate-500">
                                {extra.unknownsTitle}
                              </p>
                              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-600">
                                {msg.data.unknownsAndAssumptions.map((item, i) => (
                                  <li key={i}>{item}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}

                    {/* Why This Specialty + Next Steps (shown when guidance/general info or urgent/emergency) */}
                    {msg.data &&
                      (msg.data.showClinicalCards ||
                        msg.data.urgency !== "routine") &&
                      (msg.data.assistantAction === "give_guidance" ||
                        msg.data.urgency !== "routine") && (
                        <div className="space-y-2.5">
                          {msg.data.assistantAction === "give_guidance" &&
                            msg.data.specialtyReasoning && (
                              <div className="rounded-xl bg-white p-3 text-xs text-slate-700 ring-1 ring-slate-200/70">
                                <span className="font-bold text-brand-700">
                                  {extra.whySpecialtyLabel}:{" "}
                                </span>
                                <span>{msg.data.specialtyReasoning}</span>
                              </div>
                            )}

                          {msg.data.nextSteps.length > 0 && (
                            <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200/70">
                              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                {ap.nextStepsLabel}
                              </p>
                              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-700">
                                {msg.data.nextSteps.map((step, i) => (
                                  <li key={i}>{step}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}

                    {/* Navigation Action Buttons (shown only when helpful/relevant, hidden on casual/intake noise) */}
                    {msg.data &&
                      !msg.data.isSelfHarm &&
                      (msg.data.showClinicalCards ||
                        msg.data.urgency !== "routine") && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          <Link
                            href={`/find-care?tab=hospitals&specialty=${encodeURIComponent(
                              msg.data.specialty
                            )}`}
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-brand-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-brand-800"
                          >
                            <Building2 className="h-3.5 w-3.5" />
                            <span>
                              {ap.findSpecialtyPrefix} {msg.data.specialty}{" "}
                              {ap.hospitalsSuffix}
                            </span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>

                          <Link
                            href={`/find-care?tab=doctors&specialty=${encodeURIComponent(
                              msg.data.specialty
                            )}`}
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-brand-200 bg-white px-3.5 py-2 text-xs font-bold text-brand-700 hover:bg-brand-50"
                          >
                            <Stethoscope className="h-3.5 w-3.5" />
                            <span>
                              {lang === "hi"
                                ? `${msg.data.specialty} डॉक्टर खोजें`
                                : `Find ${msg.data.specialty} doctors`}
                            </span>
                          </Link>

                          {msg.data.suggestedTreatmentId && (
                            <Link
                              href={`/cost?treatment=${encodeURIComponent(
                                msg.data.suggestedTreatmentId
                              )}`}
                              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:border-brand-700/40 hover:text-brand-700"
                            >
                              <IndianRupee className="h-3.5 w-3.5 text-brand-700" />
                              <span>{ap.estimateCostBtn}</span>
                            </Link>
                          )}

                          {msg.data.relatedCondition && (
                            <Link
                              href={`/health/${msg.data.relatedCondition.slug}`}
                              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3.5 py-2 text-xs font-bold text-brand-700 hover:bg-brand-100"
                            >
                              <BookOpen className="h-3.5 w-3.5 shrink-0" />
                              <span>
                                {lang === "hi"
                                  ? `${msg.data.relatedCondition.name.hi} के बारे में जानें`
                                  : `Learn about ${msg.data.relatedCondition.name.en}`}
                              </span>
                            </Link>
                          )}
                        </div>
                      )}

                    {/* Transparency Footer (shown on clinical guidance / health info / urgent cards) */}
                    {msg.data &&
                      (msg.data.showClinicalCards ||
                        msg.data.urgency !== "routine") && (
                      <div className="flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-2.5 text-2xs text-slate-500">
                        <span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 font-semibold text-slate-700 ring-1 ring-slate-200">
                          {msg.data.source === "gemini" ? (
                            <Sparkles className="h-3 w-3 text-brand-700" />
                          ) : (
                            <Cpu className="h-3 w-3 text-brand-700" />
                          )}
                          <span>
                            {ap.howMadeLabel}:{" "}
                            {msg.data.fallbackReason
                              ? extra.fallbackBadges[msg.data.fallbackReason]
                              : ap.sourceLabels[msg.data.source]}
                          </span>
                        </span>

                        {msg.data.matchedKeywords.length > 0 && (
                          <span>
                            {ap.whySuggestion}:{" "}
                            <strong className="text-slate-700">
                              {msg.data.matchedKeywords.join(", ")}
                            </strong>
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Big Red Emergency Card (if urgency === "emergency") */}
                  {msg.data?.urgency === "emergency" && (
                    <div className="rounded-2xl border-2 border-red-500 bg-red-600 p-4 text-white shadow-md">
                      <div className="flex items-center gap-2 text-sm font-extrabold">
                        {msg.data.isSelfHarm ? (
                          <HeartHandshake className="h-5 w-5 shrink-0" />
                        ) : (
                          <Ambulance className="h-5 w-5 shrink-0" />
                        )}
                        <span>{ap.emergencyCardTitle}</span>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-2">
                        {msg.data.isSelfHarm && (
                          <a
                            href="tel:14416"
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-extrabold text-red-700 shadow-xs"
                          >
                            <PhoneCall className="h-4 w-4" />
                            <span>{ap.teleManasBtn}</span>
                          </a>
                        )}
                        <a
                          href="tel:108"
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-extrabold text-red-700 shadow-xs"
                        >
                          <PhoneCall className="h-4 w-4" />
                          <span>{ap.call108Btn}</span>
                        </a>
                        <a
                          href="tel:112"
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/50 bg-red-700 px-4 py-2 text-xs font-extrabold text-white"
                        >
                          <PhoneCall className="h-4 w-4" />
                          <span>{ap.call112Btn}</span>
                        </a>
                        {!msg.data.isSelfHarm && (
                          <Link
                            href="/emergency?from=assistant"
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/50 bg-red-800/70 px-4 py-2 text-xs font-bold text-white hover:bg-red-800"
                          >
                            <span>{ap.emergencyHospitalsBtn}</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )
          )}

          {/* Typing Indicator */}
          {loading && (
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-700 text-white">
                <Bot className="h-5 w-5" />
              </div>
              <div className="rounded-2xl bg-slate-50 px-4 py-3 text-xs font-medium text-slate-600 ring-1 ring-slate-200">
                <span className="animate-pulse">{ap.typing}</span>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
              {errorMsg}
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Input Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="flex items-center gap-2 border-t border-slate-200 p-3 sm:p-4"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={ap.inputPlaceholder}
            aria-label={ap.inputPlaceholder}
            className="min-h-[48px] min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 focus:border-brand-700 focus:bg-white focus:outline-none"
          />

          {/* Web Speech API Voice Input (hidden automatically if unsupported) */}
          {speechSupported && (
            <button
              type="button"
              onClick={toggleVoiceInput}
              aria-label={listening ? ap.micListening : ap.micStart}
              title={listening ? ap.micListening : ap.micStart}
              className={`inline-flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-xl border transition-colors ${
                listening
                  ? "relative border-brand-700 bg-brand-700 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-brand-50 hover:text-brand-700"
              }`}
            >
              {listening && (
                <span
                  aria-hidden
                  className="sehat-ring pointer-events-none absolute inset-1 rounded-xl bg-brand-500"
                />
              )}
              <Mic className="relative h-5 w-5" />
            </button>
          )}

          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-bold text-white shadow-xs transition-colors hover:bg-brand-800 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">{ap.sendBtn}</span>
          </button>
        </form>
      </div>
    </div>
  );
}

export default function AssistantPage() {
  return (
    <Suspense
      fallback={
        <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-slate-100" />
      }
    >
      <AssistantContent />
    </Suspense>
  );
}
