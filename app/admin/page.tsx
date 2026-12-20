"use client";

import React, { useCallback, useState } from "react";
import {
  CheckCircle2,
  Download,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Sliders,
  Stethoscope,
  Trash2,
} from "lucide-react";

interface AdminFacilityRow {
  id: string;
  name_display: string;
  facility_type: string;
  care_level: number;
  phone: string | null;
  provenance: string;
  confidence: number;
  verified_at: string | null;
  pmjay_empanelled: boolean | null;
  quality_index: string | null;
}

interface AdminAssumptionRow {
  id: string;
  kind: string;
  key: string;
  low: number;
  high: number;
  rationale: string;
}

interface AdminReportRow {
  id: string;
  facility_id: string | null;
  field: string;
  message: string;
  status: string;
  created_at: string;
}

interface AuditRow {
  id: string;
  actor: string;
  action: string;
  target_table: string;
  target_id: string;
  changes: unknown;
  created_at: string;
}

export default function AdminPage() {
  const [passcode, setPasscode] = useState("");
  const [authed, setAuthed] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [tab, setTab] = useState<"facilities" | "assumptions" | "reports" | "doctors" | "audit">(
    "facilities"
  );
  const [searchQ, setSearchQ] = useState("");

  const [facilities, setFacilities] = useState<AdminFacilityRow[]>([]);
  const [assumptions, setAssumptions] = useState<AdminAssumptionRow[]>([]);
  const [reports, setReports] = useState<AdminReportRow[]>([]);
  const [auditLog, setAuditLog] = useState<AuditRow[]>([]);
  const [reviewMatchesCsv, setReviewMatchesCsv] = useState<string[]>([]);

  // Demo doctor creation form
  const [docFacId, setDocFacId] = useState("");
  const [docName, setDocName] = useState("Dr. S. Kulkarni");
  const [docSpec, setDocSpec] = useState("Cardiology");
  const [docFee, setDocFee] = useState("500");

  const loadData = useCallback(
    async (codeToUse: string, qOverride?: string) => {
      setLoading(true);
      setAuthError(null);
      try {
        const res = await fetch(
          `/api/admin?q=${encodeURIComponent(qOverride ?? searchQ)}`,
          {
            headers: { "x-admin-passcode": codeToUse },
          }
        );
        if (res.status === 401) {
          setAuthed(false);
          setAuthError("Invalid admin passcode.");
          setLoading(false);
          return;
        }
        const json = await res.json();
        setAuthed(true);
        setFacilities(json.facilities ?? []);
        setAssumptions(json.assumptions ?? []);
        setReports(json.reports ?? []);
        setAuditLog(json.auditLog ?? []);
        setReviewMatchesCsv(json.reviewMatchesCsv ?? []);
        if (!docFacId && json.facilities?.[0]?.id) {
          setDocFacId(json.facilities[0].id);
        }
      } catch {
        setAuthError("Could not reach Admin API.");
      } finally {
        setLoading(false);
      }
    },
    [searchQ, docFacId]
  );

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    loadData(passcode);
  };

  const runAction = async (payload: Record<string, unknown>, msg: string) => {
    setStatusMsg(null);
    const res = await fetch("/api/admin", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-admin-passcode": passcode,
      },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      setStatusMsg(msg);
      await loadData(passcode);
    } else {
      const err = await res.json();
      setStatusMsg(err.error || "Action failed.");
    }
  };

  const handleCsvDownload = async (kind: "facilities" | "assumptions") => {
    const res = await fetch(`/api/admin?export=${kind}`, {
      headers: { "x-admin-passcode": passcode },
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sehatsaarthi-${kind}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!authed) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 text-[#0F766E]">
          <Lock className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-slate-900">
          SehatSaarthi Admin &amp; Audit Console
        </h1>
        <p className="mt-1 text-xs text-slate-600">
          Server-side authenticated operations for verification, pricing assumptions, quality recomputation, and data error queues.
        </p>

        <form onSubmit={handleLogin} className="mt-5 space-y-3">
          <div>
            <label htmlFor="admin-passcode" className="block text-xs font-bold text-slate-700">
              Admin Passcode (`ADMIN_PASSCODE`)
            </label>
            <input
              id="admin-passcode"
              type="password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Enter server passcode..."
              className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-[#0F766E] focus:bg-white"
              required
            />
          </div>
          {authError && (
            <p className="text-xs font-semibold text-red-600">{authError}</p>
          )}
          <button
            type="submit"
            disabled={loading}
            className="min-h-[44px] w-full rounded-xl bg-[#0F766E] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#115E59] disabled:opacity-50"
          >
            {loading ? "Verifying..." : "Unlock Admin Console"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Global Admin Actions */}
      <div className="flex flex-col gap-4 rounded-2xl border border-teal-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-[#0F766E]">
            <ShieldCheck className="h-3.5 w-3.5" /> Server-Authenticated Admin
          </span>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">
            Data Trust &amp; Audit Console
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              runAction(
                { action: "recompute_quality_index" },
                "Recomputed Quality Index from editable assumptions and logged to audit trail."
              )
            }
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-bold text-white hover:bg-[#115E59]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Recompute Quality Index</span>
          </button>
          <button
            type="button"
            onClick={() => handleCsvDownload("facilities")}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
          >
            <Download className="h-3.5 w-3.5 text-[#0F766E]" />
            <span>Export Facilities CSV</span>
          </button>
          <button
            type="button"
            onClick={() => handleCsvDownload("assumptions")}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
          >
            <Download className="h-3.5 w-3.5 text-[#0F766E]" />
            <span>Export Assumptions CSV</span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-900"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-700" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["facilities", `Facilities & Verification (${facilities.length})`],
            ["assumptions", `Pricing & Quality Assumptions (${assumptions.length})`],
            ["reports", `Review & Data Reports (${reports.length})`],
            ["doctors", "Add Demo Doctor"],
            ["audit", `Audit Log (${auditLog.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`min-h-[40px] rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
              tab === id
                ? "bg-[#0F766E] text-white"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-teal-50"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === "facilities" && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Search facility name or ID..."
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs"
              />
            </div>
            <button
              type="button"
              onClick={() => loadData(passcode, searchQ)}
              className="min-h-[42px] rounded-xl bg-slate-900 px-4 text-xs font-bold text-white"
            >
              Search DB
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="bg-slate-50 font-bold text-slate-600">
                <tr>
                  <th className="px-3 py-2.5">Facility</th>
                  <th className="px-2 py-2.5">Type · Level</th>
                  <th className="px-2 py-2.5">QI</th>
                  <th className="px-2 py-2.5">Provenance</th>
                  <th className="px-2 py-2.5">PM-JAY</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {facilities.map((f) => (
                  <tr key={f.id}>
                    <td className="px-3 py-2.5">
                      <div className="font-bold text-slate-900">{f.name_display}</div>
                      <div className="font-mono text-[10px] text-slate-500">{f.id}</div>
                    </td>
                    <td className="px-2 py-2.5">
                      {f.facility_type} · L{f.care_level}
                    </td>
                    <td className="px-2 py-2.5 font-bold">{f.quality_index ?? "—"}</td>
                    <td className="px-2 py-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          f.provenance === "official"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {f.provenance} ({f.confidence})
                      </span>
                    </td>
                    <td className="px-2 py-2.5">
                      {f.pmjay_empanelled === true
                        ? "Verified Yes"
                        : f.pmjay_empanelled === false
                        ? "Verified No"
                        : "NULL (unknown)"}
                    </td>
                    <td className="px-3 py-2.5 text-right space-x-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            {
                              action: "update_facility",
                              id: f.id,
                              mark_verified: true,
                              pmjay_empanelled: true,
                            },
                            `Marked ${f.name_display} as verified official & PM-JAY empanelled.`
                          )
                        }
                        className="rounded-lg bg-teal-50 px-2.5 py-1 text-[11px] font-bold text-[#0F766E] hover:bg-teal-100"
                      >
                        Mark Verified
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "assumptions" && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Sliders className="h-4 w-4 text-[#0F766E]" />
            <span>Editable Pricing &amp; Quality Assumptions</span>
          </div>
          <div className="space-y-2.5">
            {assumptions.map((a) => (
              <AssumptionEditorRow
                key={a.id}
                row={a}
                onSave={(low, high) =>
                  runAction(
                    { action: "upsert_assumption", id: a.id, low, high },
                    `Updated assumption ${a.kind}:${a.key}.`
                  )
                }
              />
            ))}
          </div>
        </section>
      )}

      {tab === "reports" && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              User Correction Reports (`data_reports`)
            </h2>
            {reports.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">No reports submitted yet.</p>
            ) : (
              <div className="mt-3 space-y-2">
                {reports.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                  >
                    <div>
                      <span className="font-bold text-slate-900">
                        [{r.status.toUpperCase()}] {r.field}
                      </span>{" "}
                      <span className="font-mono text-slate-500">
                        ({r.facility_id || "general"})
                      </span>
                      <p className="mt-0.5 text-slate-700">{r.message}</p>
                    </div>
                    {r.status === "open" && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              { action: "resolve_report", id: r.id, status: "resolved" },
                              `Resolved report #${r.id}.`
                            )
                          }
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white"
                        >
                          Resolve
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              { action: "resolve_report", id: r.id, status: "dismissed" },
                              `Dismissed report #${r.id}.`
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700"
                        >
                          <Trash2 className="h-3 w-3" /> Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <h2 className="text-base font-bold text-slate-900">
              Fuzzy Match Queue (`/db/review/matches.csv`)
            </h2>
            <pre className="mt-2 max-h-48 overflow-auto rounded-xl bg-slate-900 p-3 text-[11px] text-slate-100">
              {reviewMatchesCsv.join("\n") || "Empty queue"}
            </pre>
          </div>
        </section>
      )}

      {tab === "doctors" && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm max-w-xl space-y-4">
          <div className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Stethoscope className="h-5 w-5 text-[#0F766E]" />
            <span>Add Fictional Demo Doctor (`Dr. X. Surname`)</span>
          </div>
          <div className="grid gap-3">
            <input
              type="text"
              value={docFacId}
              onChange={(e) => setDocFacId(e.target.value)}
              placeholder="Facility ID (e.g. osm-node-...)"
              className="min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs"
            />
            <input
              type="text"
              value={docName}
              onChange={(e) => setDocName(e.target.value)}
              placeholder="Dr. X. Surname"
              className="min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs"
            />
            <input
              type="text"
              value={docSpec}
              onChange={(e) => setDocSpec(e.target.value)}
              placeholder="Specialty (e.g. Cardiology)"
              className="min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs"
            />
            <input
              type="number"
              value={docFee}
              onChange={(e) => setDocFee(e.target.value)}
              placeholder="Consultation Fee (INR)"
              className="min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs"
            />
            <button
              type="button"
              onClick={() =>
                runAction(
                  {
                    action: "create_demo_doctor",
                    facilityId: docFacId,
                    displayName: docName,
                    specialty: docSpec,
                    fee: Number(docFee),
                  },
                  `Added Demo profile ${docName} to ${docFacId}.`
                )
              }
              className="min-h-[44px] rounded-xl bg-[#0F766E] px-4 text-xs font-bold text-white"
            >
              Create Demo Doctor Profile
            </button>
          </div>
        </section>
      )}

      {tab === "audit" && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <h2 className="text-base font-bold text-slate-900">
            Admin Audit Log (`admin_audit_log`)
          </h2>
          {auditLog.length === 0 ? (
            <p className="text-xs text-slate-500">No admin mutations recorded yet.</p>
          ) : (
            <div className="space-y-2">
              {auditLog.map((a) => (
                <div
                  key={a.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                >
                  <div className="flex justify-between font-bold text-slate-900">
                    <span>
                      {a.action} → {a.target_table} ({a.target_id})
                    </span>
                    <span className="font-normal text-slate-500">
                      {new Date(a.created_at).toLocaleString()}
                    </span>
                  </div>
                  <pre className="mt-1 overflow-x-auto text-[11px] text-slate-600">
                    {JSON.stringify(a.changes)}
                  </pre>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function AssumptionEditorRow({
  row,
  onSave,
}: {
  row: AdminAssumptionRow;
  onSave: (low: number, high: number) => void;
}) {
  const [low, setLow] = useState(String(row.low));
  const [high, setHigh] = useState(String(row.high));

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
      <div className="min-w-[220px] flex-1">
        <span className="font-mono font-bold text-slate-900">
          {row.kind}: {row.key}
        </span>
        <p className="text-[11px] text-slate-600">{row.rationale}</p>
      </div>
      <div className="flex items-center gap-2">
        <input
          type="number"
          step="0.01"
          value={low}
          onChange={(e) => setLow(e.target.value)}
          className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold"
        />
        <span className="text-slate-400">–</span>
        <input
          type="number"
          step="0.01"
          value={high}
          onChange={(e) => setHigh(e.target.value)}
          className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold"
        />
        <button
          type="button"
          onClick={() => onSave(Number(low), Number(high))}
          className="rounded-lg bg-[#0F766E] px-3 py-1.5 font-bold text-white"
        >
          Save
        </button>
      </div>
    </div>
  );
}
