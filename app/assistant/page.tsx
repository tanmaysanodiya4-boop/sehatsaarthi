"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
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
  IndianRupee,
  Mic,
  MicOff,
  PhoneCall,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  User,
} from "lucide-react";
import { useLang } from "@/lib/i18n";
import { getConditionsBySpecialty } from "@/lib/data";
import { analyze, type UrgencyLevel } from "@/lib/symptomEngine";

interface ChatApiResponse {
  reply: string;
  specialty: string;
  urgency: UrgencyLevel;
  nextSteps: string[];
  redFlags?: string[];
  source: "gemini" | "rules";
  matchedKeywords: string[];
  suggestedTreatmentId?: string;
  relatedCondition?: {
    slug: string;
    name: { en: string; hi: string };
  };
  isSelfHarm?: boolean;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  data?: ChatApiResponse;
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
  const searchParams = useSearchParams();
  const qParam = searchParams.get("q");

  // Chat history lives strictly in component state (no localStorage)
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (qParam) {
      setInput(qParam);
    }
  }, [qParam]);

  // Progressive Web Speech API support
  const [speechSupported, setSpeechSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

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

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || loading) return;

    setErrorMsg(null);
    setInput("");

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text,
    };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, lang }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Request failed");
      }
      const data = json as ChatApiResponse;
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: data.reply,
          data,
        },
      ]);
    } catch {
      // Offline / slow-network fallback: run deterministic symptomEngine rules in the browser
      const analysis = analyze(text, lang);
      const related = getConditionsBySpecialty(analysis.primarySpecialty)[0];
      const offlineReply =
        analysis.isSelfHarm
          ? lang === "hi"
            ? "आपकी सुरक्षा सबसे महत्वपूर्ण है। कृपया अभी 14416 (Tele-MANAS) या आपातकाल के लिए 112 पर कॉल करें।"
            : "Your safety matters most right now. Please call 14416 (Tele-MANAS) or 112 immediately to speak with someone who can support you."
          : analysis.urgency === "emergency"
          ? lang === "hi"
            ? `तत्काल चिकित्सकीय सहायता लें (ऑफ़लाइन नियम इंजन)। आपातकाल के लिए 108 / 112 पर कॉल करें। संभावित विभाग: ${analysis.primarySpecialty}।`
            : `Seek urgent medical attention immediately (offline rule engine). Call 108 / 112. Suggested department: ${analysis.primarySpecialty}.`
          : lang === "hi"
          ? `ऑफ़लाइन नियम मार्गदर्शन: लक्षणों के आधार पर ${analysis.primarySpecialty} विशेषज्ञ से परामर्श लें। यह निदान नहीं है; डॉक्टर से जांच कराएं।`
          : `Offline rule-based guidance: Based on your message, consider consulting ${analysis.primarySpecialty}. This is not a diagnosis; confirm with a qualified doctor.`;

      const fallbackData: ChatApiResponse = {
        reply: offlineReply,
        specialty: analysis.primarySpecialty,
        urgency: analysis.urgency,
        nextSteps: analysis.nextSteps,
        redFlags: analysis.redFlags,
        source: "rules",
        matchedKeywords: analysis.matchedKeywords,
        suggestedTreatmentId: analysis.suggestedTreatmentId,
        relatedCondition:
          related && !analysis.isSelfHarm
            ? { slug: related.slug, name: related.name }
            : undefined,
        isSelfHarm: analysis.isSelfHarm,
      };
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: offlineReply,
          data: fallbackData,
        },
      ]);
    } finally {
      setLoading(false);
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
    rec.lang = lang === "hi" ? "hi-IN" : "en-IN";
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
    setMessages([]);
    setErrorMsg(null);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {/* Visible Disclaimer */}
      <div
        role="note"
        className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm font-medium text-amber-900"
      >
        <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
        <span>{ap.disclaimer}</span>
      </div>

      {/* Header */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {ap.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{ap.subtitle}</p>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={handleClearChat}
            className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{ap.clearChat}</span>
          </button>
        )}
      </div>

      {/* Chat Surface */}
      <div className="flex flex-col rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        {/* Scrollable Message Thread */}
        <div className="max-h-[540px] min-h-[340px] space-y-5 overflow-y-auto p-4 sm:p-6">
          {/* Welcome Assistant Bubble */}
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0F766E] text-white">
              <Bot className="h-5 w-5" />
            </div>
            <div className="max-w-[85%] space-y-3 rounded-2xl rounded-tl-xs bg-slate-50 p-4 text-sm leading-relaxed text-slate-800 ring-1 ring-slate-200/70">
              <p>{ap.welcomeMsg}</p>

              {/* Suggested Prompt Chips */}
              <div className="flex flex-wrap gap-2 pt-1">
                {ap.chips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => sendMessage(chip)}
                    className="rounded-full border border-teal-200 bg-white px-3 py-1.5 text-left text-xs font-medium text-[#0F766E] transition-colors hover:bg-teal-50"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Conversation Messages */}
          {messages.map((msg) =>
            msg.role === "user" ? (
              <div key={msg.id} className="flex items-start justify-end gap-3">
                <div className="max-w-[82%] rounded-2xl rounded-tr-xs bg-[#0F766E] px-4 py-3 text-sm leading-relaxed text-white shadow-xs">
                  {msg.text}
                </div>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-200 text-slate-700">
                  <User className="h-4 w-4" />
                </div>
              </div>
            ) : (
              <div key={msg.id} className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0F766E] text-white">
                  <Bot className="h-5 w-5" />
                </div>

                <div className="max-w-[88%] flex-1 space-y-3">
                  {/* Main Reply Card */}
                  <div className="space-y-3 rounded-2xl rounded-tl-xs bg-slate-50 p-4 text-sm leading-relaxed text-slate-800 ring-1 ring-slate-200/80">
                    {msg.data && (
                      <div className="flex flex-wrap items-center gap-2">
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

                        <span className="inline-flex items-center rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-[#0F766E] ring-1 ring-teal-200">
                          {msg.data.specialty}
                        </span>
                      </div>
                    )}

                    <p className="whitespace-pre-line">{msg.text}</p>

                    {/* Next Steps */}
                    {msg.data && msg.data.nextSteps.length > 0 && (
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

                    {/* Action Buttons: Find Specialty Hospitals & Estimate Cost */}
                    {msg.data && !msg.data.isSelfHarm && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Link
                          href={`/hospitals?specialty=${encodeURIComponent(
                            msg.data.specialty
                          )}`}
                          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#115E59]"
                        >
                          <Building2 className="h-3.5 w-3.5" />
                          <span>
                            {ap.findSpecialtyPrefix} {msg.data.specialty}{" "}
                            {ap.hospitalsSuffix}
                          </span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>

                        {msg.data.suggestedTreatmentId && (
                          <Link
                            href={`/cost?treatment=${encodeURIComponent(
                              msg.data.suggestedTreatmentId
                            )}`}
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:border-[#0F766E]/40 hover:text-[#0F766E]"
                          >
                            <IndianRupee className="h-3.5 w-3.5 text-[#0F766E]" />
                            <span>{ap.estimateCostBtn}</span>
                          </Link>
                        )}

                        {msg.data.relatedCondition && (
                          <Link
                            href={`/health/${msg.data.relatedCondition.slug}`}
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-bold text-[#0F766E] hover:bg-teal-100"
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

                    {/* How This Answer Was Made Badge + Matched Keywords */}
                    {msg.data && (
                      <div className="flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-2.5 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 font-semibold text-slate-700 ring-1 ring-slate-200">
                          {msg.data.source === "gemini" ? (
                            <Sparkles className="h-3 w-3 text-[#0F766E]" />
                          ) : (
                            <Cpu className="h-3 w-3 text-[#0F766E]" />
                          )}
                          <span>
                            {ap.howMadeLabel}:{" "}
                            {ap.sourceLabels[msg.data.source]}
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
                            href="/hospitals?mode=emergency"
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
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F766E] text-white">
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
            className="min-h-[48px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 focus:border-[#0F766E] focus:bg-white focus:outline-none"
          />

          {/* Web Speech API Voice Input (hidden automatically if unsupported) */}
          {speechSupported && (
            <button
              type="button"
              onClick={toggleVoiceInput}
              aria-label={listening ? ap.micListening : ap.micStart}
              title={listening ? ap.micListening : ap.micStart}
              className={`inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl border transition-colors ${
                listening
                  ? "border-red-500 bg-red-50 text-red-600 animate-pulse"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-teal-50 hover:text-[#0F766E]"
              }`}
            >
              {listening ? (
                <MicOff className="h-5 w-5" />
              ) : (
                <Mic className="h-5 w-5" />
              )}
            </button>
          )}

          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 py-2.5 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[#115E59] disabled:opacity-50"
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
