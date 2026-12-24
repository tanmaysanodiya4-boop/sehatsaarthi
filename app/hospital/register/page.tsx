"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  Phone,
  Search,
  XCircle,
} from "lucide-react";
import { useLang } from "@/lib/i18n";
import { Field, Notice, SubmitButton } from "@/components/auth/AuthUi";
import { CallMeForm } from "@/components/hospital/CallMeForm";

interface FacilityOption {
  id: string;
  name_display: string;
  city_name: string | null;
  district_name: string | null;
  facility_type: string;
}

interface ClaimItem {
  id: string;
  facility_id: string;
  facility_name: string | null;
  registration_no: string;
  status: "pending" | "approved" | "rejected";
  note: string | null;
}

interface ClaimPayload {
  authenticated?: boolean;
  user?: { role?: string; facilityId?: string | null } | null;
  facilities?: FacilityOption[];
  myClaims?: ClaimItem[];
}

const ROLES = [
  { id: "owner", en: "Owner", hi: "मालिक" },
  { id: "doctor", en: "Doctor", hi: "डॉक्टर" },
  { id: "manager", en: "Manager", hi: "मैनेजर" },
  { id: "staff", en: "Staff", hi: "स्टाफ़" },
] as const;

const PLAN_KEY = "sehat_hospital_plan";

const STATUS = {
  pending: { icon: Clock, en: "Being checked", hi: "जाँच चल रही है", style: "bg-amber-50 text-amber-900 ring-amber-200" },
  approved: { icon: CheckCircle2, en: "Approved", hi: "मंज़ूर", style: "bg-emerald-50 text-emerald-900 ring-emerald-200" },
  rejected: { icon: XCircle, en: "Not approved", hi: "मंज़ूर नहीं हुआ", style: "bg-red-50 text-red-800 ring-red-200" },
};

export default function HospitalRegisterPage() {
  const { lang } = useLang();
  const l = lang === "hi" ? "hi" : "en";
  const hi = l === "hi";

  const [query, setQuery] = useState("");
  const [me, setMe] = useState<{ signedIn: boolean; staff: boolean } | null>(null);
  const [facilities, setFacilities] = useState<FacilityOption[]>([]);
  const [searching, setSearching] = useState(true);
  const [claims, setClaims] = useState<ClaimItem[]>([]);
  const [selected, setSelected] = useState<FacilityOption | null>(null);
  const [registrationNo, setRegistrationNo] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [role, setRole] = useState<(typeof ROLES)[number]["id"] | "">("");
  const [state, setState] = useState<"idle" | "loading">("idle");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const inFlight = useRef(false);
  const latest = useRef(0);

  const load = useCallback(async (text: string) => {
    const turn = ++latest.current;
    setSearching(true);
    try {
      const res = await fetch(`/api/hospital/claim?q=${encodeURIComponent(text)}`, { cache: "no-store" });
      if (!res.ok) throw new Error("load failed");
      const json = (await res.json()) as ClaimPayload;
      if (turn !== latest.current) return; // An older search must not replace a newer one.
      setMe({
        signedIn: Boolean(json.authenticated),
        staff: json.user?.role === "hospital_staff" && Boolean(json.user.facilityId),
      });
      setFacilities(json.facilities ?? []);
      setClaims(json.myClaims ?? []);
      setError(null);
    } catch {
      if (turn !== latest.current) return;
      setError("load");
      setMe((m) => m ?? { signedIn: false, staff: false });
    }
    setSearching(false);
  }, []);

  // The plan picked on /partners survives sign-up, so it can travel with the request.
  useEffect(() => {
    const plan = new URLSearchParams(window.location.search).get("plan");
    if (plan) window.sessionStorage.setItem(PLAN_KEY, plan);
  }, []);

  // Search as you type, after a short pause.
  useEffect(() => {
    const id = window.setTimeout(() => void load(query.trim()), query ? 350 : 0);
    return () => window.clearTimeout(id);
  }, [query, load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlight.current || !selected) return;
    if (!role || registrationNo.trim().length < 3 || contactPhone.replace(/\D/g, "").length < 8) {
      setError("details");
      return;
    }
    inFlight.current = true;
    setError(null);
    setState("loading");
    try {
      const res = await fetch("/api/hospital/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          facilityId: selected.id,
          registrationNo,
          contactPhone,
          role,
          plan: window.sessionStorage.getItem(PLAN_KEY) ?? undefined,
        }),
      });
      if (res.ok) {
        setSent(true);
        setSelected(null);
        setRegistrationNo("");
        setContactPhone("");
        await load("");
        setQuery("");
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        setError(res.status === 409 ? "duplicate" : res.status === 401 ? "signin" : res.status === 429 ? "limit" : "send");
      }
    } catch {
      setError("send");
    }
    setState("idle");
    inFlight.current = false;
  };

  const ERR: Record<string, { en: string; hi: string }> = {
    load: { en: "Could not load the hospital list. Please try again.", hi: "अस्पताल सूची नहीं खुली। फिर से कोशिश करें।" },
    details: { en: "Please fill the registration number, a working phone number and your role.", hi: "रजिस्ट्रेशन नंबर, चालू फ़ोन नंबर और अपनी भूमिका भरें।" },
    duplicate: { en: "You already sent a request for this hospital. We are checking it.", hi: "इस अस्पताल का अनुरोध पहले से मिला हुआ है। जाँच चल रही है।" },
    signin: { en: "Your session ended. Please sign in again.", hi: "आपका सत्र ख़त्म हो गया। फिर से साइन इन करें।" },
    limit: { en: "Too many requests. Please wait 15 minutes.", hi: "बहुत ज़्यादा अनुरोध। 15 मिनट बाद कोशिश करें।" },
    send: { en: "Could not send the request. Please try again.", hi: "अनुरोध नहीं भेजा जा सका। फिर से कोशिश करें।" },
  };

  const pending = claims.some((c) => c.status === "pending");
  const stepNow = me?.staff ? 4 : pending ? 3 : me?.signedIn ? 2 : 1;
  const steps = [
    { en: "Your account", hi: "आपका खाता" },
    { en: "Pick hospital", hi: "अस्पताल चुनें" },
    { en: "We check", hi: "हम जाँचते हैं" },
    { en: "Your dashboard", hi: "आपका डैशबोर्ड" },
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold text-slate-900">
          {hi ? "अपना अस्पताल जोड़ें" : "Enroll your hospital"}
        </h1>
        <p className="text-sm leading-relaxed text-slate-600">
          {hi
            ? "मंज़ूरी के बाद आपका अपना डैशबोर्ड खुलता है। यह मुफ़्त है, प्लान बाद में भी ले सकते हैं।"
            : "After approval your own dashboard opens. It is free, and you can take a plan later."}
        </p>
      </header>

      <ol className="grid grid-cols-4 gap-2">
        {steps.map((s, i) => {
          const n = i + 1;
          const done = n < stepNow || (n === 4 && stepNow === 4);
          const active = n === stepNow && !done;
          return (
            <li key={s.en} aria-current={active ? "step" : undefined} className="space-y-2">
              <span className={`block h-1.5 rounded-full ${done || active ? "bg-brand-700" : "bg-slate-200"}`} />
              <span className={`flex items-center gap-1 text-xs font-bold sm:text-sm ${done || active ? "text-brand-900" : "text-slate-500"}`}>
                {done && <Check className="h-3.5 w-3.5 shrink-0" />}
                {s[l]}
              </span>
            </li>
          );
        })}
      </ol>

      {error && <Notice kind="error">{ERR[error][l]}</Notice>}
      {sent && (
        <Notice kind="success">
          {hi
            ? "अनुरोध मिल गया। हमारी टीम नंबर जाँचेगी और अस्पताल को कॉल कर सकती है। मंज़ूरी पर ईमेल आएगा और डैशबोर्ड यहीं से खुलेगा।"
            : "Request received. Our team checks the number and may call the hospital. You get an email when it is approved, and your dashboard opens from here."}
        </Notice>
      )}

      {me === null ? (
        <div className="flex h-56 items-center justify-center rounded-3xl border border-slate-200 bg-white text-slate-400">
          <Loader2 className="h-6 w-6 animate-spin" aria-label={hi ? "खुल रहा है" : "Loading"} />
        </div>
      ) : (
        <>
          {me.staff && (
            <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-night p-6 text-white">
              <p className="text-lg font-bold">{hi ? "आपका डैशबोर्ड तैयार है।" : "Your dashboard is ready."}</p>
              <Link
                href="/portal"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-white px-5 text-sm font-extrabold text-brand-900"
              >
                {hi ? "डैशबोर्ड खोलें" : "Open dashboard"} <ArrowRight className="h-4 w-4" />
              </Link>
            </section>
          )}

          {claims.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-lg font-bold text-slate-900">{hi ? "आपके अनुरोध" : "Your requests"}</h2>
              <ul className="divide-y divide-slate-100 rounded-3xl border border-slate-200 bg-white px-5">
                {claims.map((c) => {
                  const s = STATUS[c.status] ?? STATUS.pending;
                  return (
                    <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-4">
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900">{c.facility_name || c.facility_id}</p>
                        <p className="text-xs text-slate-600">
                          {hi ? "रजिस्ट्रेशन नंबर" : "Registration no."} {c.registration_no}
                        </p>
                        {c.status === "rejected" && c.note && (
                          <p className="mt-1 text-sm text-slate-700">{c.note}</p>
                        )}
                      </div>
                      <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ring-1 ${s.style}`}>
                        <s.icon className="h-3.5 w-3.5" />
                        {s[l]}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {!me.signedIn ? (
            <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
              <h2 className="text-xl font-bold text-slate-900">
                {hi ? "पहले आपका खाता" : "First, your account"}
              </h2>
              <p className="text-sm text-slate-600">
                {hi
                  ? "एक मिनट लगता है। इससे हमें पता चलता है कि अनुरोध किसने भेजा।"
                  : "It takes a minute. It tells us who is asking for the hospital."}
              </p>
              <div className="flex flex-col gap-3 sm:flex-row">
                <Link
                  href="/signup?for=hospital"
                  className="inline-flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 text-sm font-extrabold text-white hover:bg-brand-800"
                >
                  {hi ? "खाता बनाएँ" : "Create account"} <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/hospital/login?next=/hospital/register"
                  className="inline-flex min-h-[50px] flex-1 items-center justify-center rounded-xl border border-slate-200 px-5 text-sm font-bold text-slate-800 hover:bg-slate-50"
                >
                  {hi ? "खाता है, साइन इन करें" : "I have one, sign in"}
                </Link>
              </div>
            </section>
          ) : (
            !me.staff && (
              <section className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
                <h2 className="text-xl font-bold text-slate-900">
                  {selected ? (hi ? "अस्पताल की जानकारी" : "Hospital details") : hi ? "अपना अस्पताल खोजें" : "Find your hospital"}
                </h2>

                {selected ? (
                  <form onSubmit={submit} noValidate className="sehat-appear space-y-4">
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-brand-50 p-4 ring-1 ring-brand-900/10">
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900">{selected.name_display}</p>
                        <p className="text-xs text-slate-600">{selected.city_name || selected.district_name || "Madhya Pradesh"}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelected(null)}
                        disabled={state !== "idle"}
                        className="min-h-[44px] shrink-0 px-2 text-sm font-bold text-brand-800 hover:underline"
                      >
                        {hi ? "बदलें" : "Change"}
                      </button>
                    </div>
                    <Field
                      label={hi ? "अस्पताल का रजिस्ट्रेशन नंबर" : "Hospital registration number"}
                      icon={FileText}
                      maxLength={60}
                      value={registrationNo}
                      onValue={setRegistrationNo}
                      disabled={state !== "idle"}
                      invalid={error === "details" && registrationNo.trim().length < 3}
                    />
                    <Field
                      label={hi ? "अस्पताल का फ़ोन" : "Hospital phone"}
                      icon={Phone}
                      type="tel"
                      inputMode="tel"
                      maxLength={20}
                      value={contactPhone}
                      onValue={setContactPhone}
                      disabled={state !== "idle"}
                      invalid={error === "details" && contactPhone.replace(/\D/g, "").length < 8}
                    />
                    <fieldset className="space-y-2">
                      <legend className="text-sm font-bold text-slate-800">{hi ? "अस्पताल में आप क्या हैं?" : "What is your role there?"}</legend>
                      <div className="flex flex-wrap gap-2">
                        {ROLES.map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            aria-pressed={role === r.id}
                            disabled={state !== "idle"}
                            onClick={() => setRole(r.id)}
                            className={`min-h-[44px] rounded-xl border px-4 text-sm font-bold ${
                              role === r.id ? "border-brand-700 bg-brand-700 text-white" : error === "details" && !role ? "border-red-400 bg-white text-slate-800" : "border-slate-300 bg-white text-slate-800"
                            }`}
                          >
                            {r[l]}
                          </button>
                        ))}
                      </div>
                    </fieldset>
                    <SubmitButton
                      state={state}
                      idle={hi ? "जाँच के लिए भेजें" : "Send for checking"}
                      loading={hi ? "भेज रहे हैं…" : "Sending…"}
                      done=""
                    />
                    <p className="text-xs leading-relaxed text-slate-500">
                      {hi
                        ? "प्रोटोटाइप: नंबर हमारी टीम खुद देखती है। किसी सरकारी रिकॉर्ड से अपने आप नहीं मिलाया जाता।"
                        : "Prototype: our team looks at the number by hand. It is not matched with a government record."}
                    </p>
                  </form>
                ) : (
                  <div className="space-y-3">
                    <Field
                      label={hi ? "अस्पताल का नाम या शहर" : "Hospital name or city"}
                      icon={Search}
                      type="search"
                      placeholder={hi ? "जैसे भोपाल, विदिशा" : "Like Bhopal or Vidisha"}
                      value={query}
                      onValue={setQuery}
                    />
                    <ul
                      aria-busy={searching}
                      className={`max-h-96 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 transition-opacity ${
                        searching ? "opacity-60" : ""
                      }`}
                    >
                      {facilities.map((f) => (
                        <li key={f.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setSelected(f);
                              setSent(false);
                              setError(null);
                            }}
                            className="flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-brand-50/70"
                          >
                            <Building2 className="h-4 w-4 shrink-0 text-brand-700" />
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-bold leading-snug text-slate-900">{f.name_display}</span>
                              <span className="block text-xs text-slate-600">
                                {f.city_name || f.district_name || "Madhya Pradesh"}
                              </span>
                            </span>
                            <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                          </button>
                        </li>
                      ))}
                      {!searching && facilities.length === 0 && (
                        <li className="p-5 text-sm text-slate-600">
                          {hi
                            ? "इस नाम से अस्पताल नहीं मिला। नाम का एक शब्द या शहर लिखकर देखें।"
                            : "No hospital with this name. Try one word of the name, or the city."}
                        </li>
                      )}
                    </ul>
                    <details className="rounded-xl border border-slate-200 px-4">
                      <summary className="flex min-h-[48px] cursor-pointer items-center text-sm font-bold text-brand-800">
                        {hi ? "मेरा अस्पताल सूची में नहीं है" : "My hospital is not in the list"}
                      </summary>
                      <div className="space-y-3 pb-4">
                        <p className="text-sm text-slate-600">
                          {hi ? "जानकारी दें। हमारी टीम कॉल करेगी और उसे सूची में जोड़ेगी।" : "Tell us about it. Our team will call you and add it to the list."}
                        </p>
                        <CallMeForm hi={hi} message="Please add my hospital to the list." />
                      </div>
                    </details>
                  </div>
                )}
              </section>
            )
          )}
        </>
      )}
    </div>
  );
}
