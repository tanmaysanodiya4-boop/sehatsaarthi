"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AdminBusinessPanel } from "@/components/AdminBusinessPanel";
import {
  CheckCircle2,
  ClipboardCheck,
  Download,
  RefreshCw,
  Search,
  ShieldCheck,
  Sliders,
  Stethoscope,
  Trash2,
  Users,
  XCircle,
} from "lucide-react";

type AdminTab =
  | "hospitals"
  | "messages"
  | "claims"
  | "facilities"
  | "users"
  | "audit"
  | "reports"
  | "assumptions"
  | "doctors";

interface AdminClaimRow {
  id: string;
  user_id: string;
  applicant_name: string | null;
  facility_id: string;
  facility_name: string | null;
  registration_no: string;
  contact_phone: string;
  status: "pending" | "approved" | "rejected";
  note: string | null;
  created_at: string;
}

interface AdminUserRow {
  id: string;
  role: "patient" | "hospital_staff" | "admin";
  full_name: string;
  phone: string | null;
  facility_id: string | null;
  facility_name: string | null;
  created_at: string;
}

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

export default function AdminDashboardClient({
  initialTab = "hospitals",
}: {
  initialTab?: AdminTab;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [loading, setLoading] = useState(true);
  const [adminEmail, setAdminEmail] = useState<string>("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [searchQ, setSearchQ] = useState("");

  const [claims, setClaims] = useState<AdminClaimRow[]>([]);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [facilities, setFacilities] = useState<AdminFacilityRow[]>([]);
  const [assumptions, setAssumptions] = useState<AdminAssumptionRow[]>([]);
  const [reports, setReports] = useState<AdminReportRow[]>([]);
  const [auditLog, setAuditLog] = useState<AuditRow[]>([]);
  const [reviewMatchesCsv, setReviewMatchesCsv] = useState<string[]>([]);

  const [docFacId, setDocFacId] = useState("");
  const [docName, setDocName] = useState("Dr. S. Kulkarni");
  const [docSpec, setDocSpec] = useState("Cardiology");
  const [docFee, setDocFee] = useState("500");

  const loadData = useCallback(
    async (qOverride?: string) => {
      setLoading(true);
      setAuthError(null);
      try {
        const res = await fetch(
          `/api/admin?q=${encodeURIComponent(qOverride ?? searchQ)}`
        );
        if (res.status === 401 || res.status === 403) {
          setAuthError("Admin role authentication required.");
          router.push("/login?next=/admin");
          return;
        }
        const json = await res.json();
        setAdminEmail(json.adminEmail ?? "");
        setClaims(json.claims ?? []);
        setUsers(json.users ?? []);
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
    [searchQ, docFacId, router]
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  const runAction = async (payload: Record<string, unknown>, msg: string) => {
    setStatusMsg(null);
    const res = await fetch("/api/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      setStatusMsg(msg);
      await loadData();
    } else {
      const err = await res.json();
      setStatusMsg(err.error || "Action failed.");
    }
  };

  const handleCsvDownload = async (kind: "facilities" | "assumptions") => {
    const res = await fetch(`/api/admin?export=${kind}`);
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sehatsaarthi-${kind}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading && facilities.length === 0 && claims.length === 0) {
    return (
      <div className="space-y-4">
        <div className="h-28 animate-pulse rounded-2xl bg-slate-100" />
        <div className="h-72 animate-pulse rounded-2xl bg-slate-100" />
      </div>
    );
  }

  if (authError) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-red-200 bg-red-50 p-6 text-xs font-semibold text-red-800">
        {authError}
      </div>
    );
  }

  const pendingClaimsCount = claims.filter((c) => c.status === "pending").length;

  return (
    <div className="space-y-6">
      {/* Header & Global Admin Actions */}
      <div className="flex flex-col gap-4 rounded-2xl border border-brand-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-bold text-brand-700">
            <ShieldCheck className="h-3.5 w-3.5" /> Admin Session ({adminEmail || "role: admin"})
          </span>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">
            SehatSaarthi admin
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
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-xs font-bold text-white hover:bg-brand-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Recompute Quality Index</span>
          </button>
          <button
            type="button"
            onClick={() => handleCsvDownload("facilities")}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
          >
            <Download className="h-3.5 w-3.5 text-brand-700" />
            <span>Facilities CSV</span>
          </button>
          <button
            type="button"
            onClick={() => handleCsvDownload("assumptions")}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
          >
            <Download className="h-3.5 w-3.5 text-brand-700" />
            <span>Assumptions CSV</span>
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
            ["hospitals", "Hospitals & income"],
            ["claims", `Approvals (${pendingClaimsCount})`],
            ["messages", "Messages"],
            ["facilities", "All facilities"],
            ["users", `Users & Roles (${users.length})`],
            ["audit", `Audit Log (${auditLog.length})`],
            ["reports", `Data Reports (${reports.length})`],
            ["assumptions", `Assumptions (${assumptions.length})`],
            ["doctors", "Demo Doctors"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`min-h-[40px] rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
              tab === id
                ? "bg-brand-700 text-white"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-brand-50"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {(tab === "hospitals" || tab === "messages") && <AdminBusinessPanel key={tab} view={tab} />}

      {/* Claims Queue Tab */}
      {tab === "claims" && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <ClipboardCheck className="h-4 w-4 text-brand-700" />
              <span>Hospitals waiting for approval</span>
            </h2>
          </div>

          {claims.length === 0 ? (
            <p className="text-xs text-slate-500">No hospital claims submitted yet.</p>
          ) : (
            <div className="space-y-3">
              {claims.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {c.facility_name || c.facility_id}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          c.status === "approved"
                            ? "bg-emerald-100 text-emerald-800"
                            : c.status === "rejected"
                            ? "bg-red-100 text-red-800"
                            : "bg-amber-100 text-amber-900"
                        }`}
                      >
                        {c.status}
                      </span>
                    </div>
                    <p className="text-slate-600">
                      Applicant: <strong>{c.applicant_name || c.user_id.slice(0, 8)}</strong> · Reg:{" "}
                      <span className="font-mono">{c.registration_no}</span> · Phone: {c.contact_phone}
                    </p>
                    {c.status === "pending" && c.note?.includes(" (demo verification). ") && (
                      <p className="font-semibold text-brand-700">{c.note.split(" (demo verification). ")[1]}</p>
                    )}
                    {c.status === "approved" && (
                      <Link href={`/portal?facilityId=${encodeURIComponent(c.facility_id)}`} className="font-bold text-brand-700 underline">
                        Open dashboard
                      </Link>
                    )}
                  </div>

                  {c.status === "pending" && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            { action: "review_claim", claimId: c.id, decision: "approved" },
                            `Approved. ${c.facility_name ?? "The hospital"} now has its own dashboard.`
                          )
                        }
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-1.5 font-bold text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            { action: "review_claim", claimId: c.id, decision: "rejected" },
                            `Rejected claim #${c.id}.`
                          )
                        }
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-red-200 bg-white px-3.5 py-1.5 font-bold text-red-700 hover:bg-red-50"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Facilities Tab */}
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
              onClick={() => loadData(searchQ)}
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
                          f.provenance === "hospital_verified" || f.provenance === "official"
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
                      <Link
                        href={`/portal?facilityId=${encodeURIComponent(f.id)}`}
                        className="inline-block rounded-lg bg-brand-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-brand-800"
                      >
                        Open dashboard
                      </Link>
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
                            `Marked ${f.name_display} as hospital_verified & PM-JAY empanelled.`
                          )
                        }
                        className="rounded-lg bg-brand-50 px-2.5 py-1 text-[11px] font-bold text-brand-700 hover:bg-brand-100"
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

      {/* Users & Roles Tab */}
      {tab === "users" && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Users className="h-4 w-4 text-brand-700" />
            <span>Users &amp; Roles (`profiles`)</span>
          </h2>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="bg-slate-50 font-bold text-slate-600">
                <tr>
                  <th className="px-3 py-2.5">User</th>
                  <th className="px-2 py-2.5">Role</th>
                  <th className="px-2 py-2.5">Linked Facility</th>
                  <th className="px-3 py-2.5 text-right">Role Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-3 py-2.5">
                      <div className="font-bold text-slate-900">{u.full_name || "Unnamed User"}</div>
                      <div className="font-mono text-[10px] text-slate-500">{u.id}</div>
                    </td>
                    <td className="px-2 py-2.5 font-bold uppercase text-brand-700">
                      {u.role}
                    </td>
                    <td className="px-2 py-2.5">
                      {u.facility_name || u.facility_id || "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right space-x-1">
                      {u.role !== "patient" && (
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              { action: "update_user_role", userId: u.id, role: "patient" },
                              `Updated user ${u.id.slice(0, 8)} to patient.`
                            )
                          }
                          className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                        >
                          Set Patient
                        </button>
                      )}
                      {u.role !== "admin" && (
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              { action: "update_user_role", userId: u.id, role: "admin" },
                              `Updated user ${u.id.slice(0, 8)} to admin.`
                            )
                          }
                          className="rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white"
                        >
                          Set Admin
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Assumptions Tab */}
      {tab === "assumptions" && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Sliders className="h-4 w-4 text-brand-700" />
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

      {/* Data Reports Tab */}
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

      {/* Doctors Tab */}
      {tab === "doctors" && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm max-w-xl space-y-4">
          <div className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Stethoscope className="h-5 w-5 text-brand-700" />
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
              className="min-h-[44px] rounded-xl bg-brand-700 px-4 text-xs font-bold text-white"
            >
              Create Demo Doctor Profile
            </button>
          </div>
        </section>
      )}

      {/* Audit Log Tab */}
      {tab === "audit" && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <h2 className="text-base font-bold text-slate-900">
            Admin &amp; Portal Audit Log (`admin_audit_log`)
          </h2>
          {auditLog.length === 0 ? (
            <p className="text-xs text-slate-500">No audit records yet.</p>
          ) : (
            <div className="space-y-2">
              {auditLog.map((a) => (
                <div
                  key={a.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                >
                  <div className="flex flex-wrap justify-between gap-2 font-bold text-slate-900">
                    <span>
                      {a.action} → {a.target_table} ({a.target_id})
                    </span>
                    <span className="font-normal text-slate-500">
                      {a.actor} · {new Date(a.created_at).toLocaleString()}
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
          className="rounded-lg bg-brand-700 px-3 py-1.5 font-bold text-white"
        >
          Save
        </button>
      </div>
    </div>
  );
}
