# SehatSaarthi — Project Map (read-only audit)

Audited 2026-12-21 on branch `feat/cost-charts` (HEAD `33d7fb2 feat(consolidate)…`).
Uncommitted work in progress by someone else at audit time: `components/CostCharts.tsx`, `lib/costEstimator.ts`,
`lib/i18n.ts`, new `app/api/cost-trends/`, `components/StockCityCostCharts.tsx`, `lib/cityTrendSeries.ts`.

> **There is no `CLAUDE.md` and no `HANDOFF.md` in the repo.** "Expected" below is taken from the task spec
> (Prompt 18 header spec, design tokens, home layout, 8 demo screens) and `README.md`.

Stack: Next.js 15 (App Router) · React 19 · Tailwind 3 · Supabase Auth + Postgres/PostGIS (`pg`) · Gemini (REST) ·
Leaflet/OSM · Recharts · tesseract.js + pdfjs (in-browser OCR) · PWA service worker. Tests are plain `tsx` scripts
in `lib/__tests__/` (only 3 are wired into `package.json`).

---

## 1. Inventory

### Pages (23) — `app/**/page.tsx`
| Route | Purpose | Demo screen? |
|---|---|---|
| `/` | Home | ✅ |
| `/assistant` | Health Check (AI triage chat, EN/HI/Hinglish) | ✅ |
| `/cost` | Cost estimator + Asli Kharcha (`?view=real`) — 3 views | ✅ |
| `/compare` | Hospital compare & ranking | ✅ |
| `/appointments` | Appointments / plan (replaced `/plan`) | ✅ |
| `/portal` | Hospital staff portal (auth-gated) | ✅ |
| `/emergency`, `/emergency/[id]` | Emergency alert flow | ✅ |
| `/insights`, `/insights/city/[slug]` | City Insights + deep report | ✅ |
| `/trust` | Trust & privacy / data provenance | ✅ |
| `/find-care` | Hospitals + doctors (`?tab=`) — replaced `/hospitals`, `/doctors` | |
| `/scan` | Report summarizer + bill check (`?mode=report|bill`) | |
| `/health`, `/health/[slug]` | Condition library | |
| `/tools` | BMI / due date | |
| `/demo` | Guided demo mode | |
| `/login`, `/signup`, `/account`, `/hospital/register` | Auth | |
| `/admin`, `/admin/claims` | Admin (auth-gated) | |

Also: `app/layout.tsx`, `app/error.tsx`, `app/not-found.tsx`, `middleware.ts` (guards only `/portal`, `/admin`, `/account`).

### Redirects (`next.config.ts`)
`/asli-kharcha → /cost?view=real` · `/report → /scan?mode=report` · `/bill-check → /scan?mode=bill` ·
`/hospitals → /find-care?tab=hospitals` · `/doctors → /find-care?tab=doctors`.
**Missing:** `/plan → /appointments` (page deleted in `a93d019`, no redirect).

### API routes (33) — data source per route
| Route | Source |
|---|---|
| `account`, `admin`, `appointments`, `auth/login`, `auth/signup`, `emergency`, `emergency/[id]`, `patient-reports`, `portal`, `reports` | Supabase Auth + Postgres |
| `auth/logout`, `auth/me` | Supabase Auth |
| `hospitals`, `treatments`, `hospital/claim` | Postgres → JSON fallback (+ Supabase) |
| `data/snapshot`, `doctors`, `facilities/[id]`, `facilities/nearby`, `facilities/nearest`, `report/doctors` | Postgres → JSON fallback |
| `estimate` | Postgres/JSON + **price calc** (`costEstimator`) |
| `compare` | Postgres/JSON + **price calc** (`procedurePrice`) |
| `conditions`, `factors` | JSON only |
| `insights`, `cost-trends` (new, uncommitted), `events` | Postgres |
| `insights/city/[slug]` | snapshot JSON via `lib/insightsServer` |
| `chat` | Gemini → rule fallback, validated by `responseValidator` |
| `report-summary`, `bill-summary`, `insights/takeaways` | Gemini (prompt-only guardrails, **not** validated) |

### `/lib` modules
- **Data:** `data.ts` (static JSON accessors), `dataProvider.tsx` (client context, fetches `/api/data/snapshot`, falls back to JSON), `db.ts` (pg pool), `supabase/{client,server,config}.ts`, `insights.ts`, `insightsServer.ts`, `geo.ts`, `location.ts`, `locationProvider.tsx`, `situation.ts` (shared patient situation in localStorage), `compareStore.tsx`, `appointments.ts`.
- **Price:** `costEstimator.ts`, `realCost.ts`, `costModel.ts` (exported sklearn trees), `procedurePrice.ts`, `data.ts#estimateTreatmentCost`, `billAnalyzer.ts`, `recommend.ts` (ranking).
- **AI / assistant:** `assistant/{conversationManager, fallbackResponder, geminiClient, hinglishNormalizer, knowledgeMapper, memoryStore, piiScrubber, responseValidator, assistantI18n, types}.ts`, `symptomEngine.ts`, `findingsToSpecialty.ts`.
- **Scan:** `ocr.ts`, `billParser.ts`, `reportParser.ts`, `referenceRanges.ts`.
- **Other:** `i18n.ts` (1.5k lines, EN/HI strings), `qualityIndex.ts`, `authSecurity.ts`, `types.ts`.

### Components (`/components`, flat — no `components/ui/`)
AppShell (header, More menu, info strip, sign-in modal, mobile tabs — 1k lines), AddToPlanFlow, NextAppointmentWidget,
CostCharts, RealCostWaterfallChart, FairPriceGauge, CompareCharts, TreatmentPicker, HospitalMap, HospitalFilters,
FacilityDetailModal, CityTownPicker, SituationBar, ScanInputPanel, Insights (CityInsightsCharts, CityDeepReportClient,
CityFacilityMap, InsightsMap), ProvenanceBadge, LocationChip, LocationPermissionSheet, SensitiveCareBanner,
AssistantMemoryDrawer, AdminDashboardClient, ConditionDetailClient, PlaceholderPage, PwaRegister.
New uncommitted: StockCityCostCharts.

### Data files
`data/hospitals.json` (30), `treatments.json` (140), `conditions.json` (41), `towns.json` (18), `factors.json`,
`insights_snapshot.json` (680 KB). `public/model/{cost_model.json,metrics.json}`. `ml/` (data.csv, train/generate scripts).
`db/cache/` OSM raw (git-ignored), `db/templates/*.csv`, `db/review/*.csv`, `db/data/*.ts`.

### Migrations / DB
`db/schema.sql`, `db/rls.sql`, `db/migrations/{auth, portal, appointments, insights_views, addendum_treatments}.sql`;
scripts `db/apply-schema.ts`, `apply-migrations.ts`, `seed-demo.ts`, `seed-stage-c.ts`, `import-hbp.ts`, `ingest-*.ts`,
`export-snapshot.ts`, `run-stage-b.ts`, `check-connection.ts`.

### Environment variable names (no values)
Read by code: `GEMINI_API_KEY`, `GEMINI_MODEL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`,
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `ADMIN_PASSCODE`, `DEMO_ACCOUNT_PASSWORD`,
`SHOW_DEMO_RATINGS`, `ANONYMIZE_DEMO_NAMES`, `NODE_ENV`.
Present in `.env.local`: `GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL` only.

---

## 2. Data flow

```
UI page (client)
  ├─ useDataTrust()  ── fetch /api/data/snapshot ──► Postgres (pg, DATABASE_URL)
  │        └─ instant fallback: lib/data.ts ◄── data/*.json            (mode: live | offline)
  ├─ useSituation() (lib/situation.ts, localStorage) — shared treatment/city/room/income across Cost, Compare, Home
  ├─ price: lib/costEstimator.estimate / estimateForHospital ──► lib/costModel (tree model, public/model)
  │         lib/realCost.calculateRealCost (PM-JAY, insurance, travel, wages)   ← computed IN THE BROWSER
  ├─ /api/compare ──► lib/procedurePrice.computeProcedurePrice                  ← separate server-side price path
  ├─ /api/chat ──► piiScrubber → conversationManager → Gemini (geminiClient, 1 retry)
  │                  └─ fail/missing key/malformed/invalid → fallbackResponder (rules) → responseValidator
  ├─ /scan: OCR in browser (tesseract/pdfjs) → billParser/reportParser → optional Gemini rewrite
  └─ auth pages ──► /api/auth/* ──► Supabase Auth; middleware reads role from public.profiles
```

---

## 3. What exists vs what the spec expects

| Spec item | Status |
|---|---|
| Header: Health Check + Asli Kharcha primary links | ✅ exists (Asli Kharcha → `/cost?view=real`, spec says `/cost`) |
| Red Emergency pill, language window, sign-in modal (Patient/Hospital/Admin tabs) | ✅ exists in `AppShell` — needs check that the modal reuses `/login` UI rather than duplicating it |
| ⋮ More menu: Find care, Scan, Learn, Insights, My stuff, About | ✅ groups exist, filtered by `EXISTING_ROUTES` |
| Honest info strip with live numbers | ⚠️ uses `useDataTrust`, but `conditionsCount: 41` is hard-coded |
| Mobile tabs Home / Health Check / Find care / Asli Kharcha / Appointments | ✅ exists |
| Design tokens (teal #0F766E, header #062E2C, strip #E6F4F1, bg #F8FAFC, radius 16, savings/amber, trust badges) | ⚠️ partial: only `brand.*` in Tailwind; 29 unique hex colours hard-coded across pages |
| Inter + Noto Sans Devanagari | ✅ in `layout.tsx` |
| Shared Button/Card/Badge/Tabs/Modal/Tooltip/Skeleton/EmptyState/Stat | ❌ none — no `components/ui/` |
| `<PriceCompare/>` on Home, Cost, Compare, Appointments | ❌ does not exist |
| Home: hero + 2 buttons, emergency strip, 3 steps, live stats, trust row, ≤6 cards | ⚠️ hero has 3 buttons (Asli Kharcha, Demo, Assistant); stats are **hard-coded strings**, not live; 6 cards ✅; trust row unclear |
| 40-prompt EN/HI/Hinglish test set; no-medicine check; Gemini fallback test | ⚠️ many assistant tests exist (Phase1–6, V2–V4) but not wired to `npm` scripts; no single 40-prompt set; no fallback test |

---

## 4. Duplicated price logic

Five places compute a rupee price for a treatment:
1. `lib/costEstimator.ts` — main estimator (tree model + factors) — used by Cost, Demo, Compare, Find care, `/api/estimate`, `billAnalyzer`.
2. `lib/realCost.ts` — out-of-pocket on top of #1 — used by Home, Cost, Compare, Demo.
3. `lib/procedurePrice.ts` — seeded-random per-facility price — used only by `/api/compare`.
4. `lib/data.ts#estimateTreatmentCost` — older estimator, **no callers** (dead code).
5. `db/seed-stage-c.ts` — seeds `facility_procedure_prices` with its own multipliers.

**Risk:** `/compare` uses both #1/#2 (client) and #3 (server `/api/compare`) — the same hospital can show two
different prices on one screen, and neither will match Cost if the situation differs. `consolidationCheck.test.ts`
only bans a few identifier patterns, so #3 and #4 pass it.

---

## 5. Dead links / missing redirects

All work via redirects today (the link test passes), but these still point at legacy URLs and lose a hop:
- `/hospitals?mode=emergency` — `app/assistant/page.tsx:791`, `app/emergency/page.tsx:182`, `app/emergency/[id]/page.tsx:298`
  (redirect drops into `/find-care?tab=hospitals&mode=emergency` — check that `find-care` honours `mode=emergency`).
- `/hospitals` — `app/compare/page.tsx:386`, `app/not-found.tsx:41`.
- `lib/locationProvider.tsx:30-33` lists `/hospitals`, `/doctors`, `/report` as location-aware paths — these never render now, so location prompts may not fire on `/find-care` / `/scan`.
- `/plan` — deleted, **no redirect** (old bookmarks, PWA shortcuts → 404).
- `public/sw.js` pre-caches `/api/hospitals`, `/api/treatments`, `/api/factors` — fine; verify `manifest.json` shortcuts don't reference removed routes.

---

## 6. Top 10 risks for a demo

1. **The build fails right now** with the uncommitted cost-charts edits: 5 TS errors in `app/cost/page.tsx`
   (`CityComparisonChart` no longer exported from `CostCharts`; `xaiTitle`, `xaiSub`, `featureLabels` missing from `i18n`).
   The `/cost` screen (3 demo views) is broken until those edits are finished or reverted.
2. **Two price engines on `/compare`** (see §4) — inconsistent numbers on screen are the easiest thing for a judge to spot.
3. **Home stats are hard-coded** ("30 Hospitals", "120 ML Trees") — contradicts the "honest, live numbers" pitch if the DB has more/less.
4. **Gemini output on `/scan` and Insights takeaways is not run through `responseValidator`** — only prompt instructions prevent medicine names/doses/diagnosis.
5. **No `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `.env.local`** — browser Realtime is off and middleware verifies through the service-role fallback; if Supabase is slow (4 s timeout) `/portal` bounces to `/login?auth_unavailable=1` mid-demo.
6. **Hard-coded fallback secrets** in `lib/db.ts` (admin passcode) and `db/seed-demo.ts` (demo password) because those env vars are unset — fine for a hackathon, bad if the repo is public.
7. **No shared UI components / tokens** — 29 hard-coded colours; any polish pass has to touch every page individually, high regression risk at 375 px.
8. **Very large client pages** (`compare` 1.3k lines, `cost` 1.1k, `find-care` 1.1k, `AppShell` 1k) — slow first paint on mobile, risky to edit under time pressure.
9. **Offline/JSON fallback vs live DB drift** — `trustCounts` defaults (3 districts, 41 conditions) render first, then jump when the snapshot arrives; the info strip can visibly change numbers during the demo.
10. **Tests aren't in CI or `npm test`** — only 3 of 19 test files have scripts; nothing guards the assistant safety rules or the Gemini fallback before a demo.

---

## 7. Suggested order once "go" is given
1. Get the build green (coordinate with whoever owns the cost-charts edits — do not overwrite them).
2. Header fixes (Asli Kharcha → `/cost`, live counts, replace legacy `/hospitals` links, add `/plan` redirect).
3. Tokens in `tailwind.config.ts` + `components/ui/*` + `<PriceCompare/>` built on `costEstimator` + `realCost` only.
4. Home rewrite to spec. 5. Demo-screen polish at 375/768/1280. 6. Assistant 40-prompt set + safety + fallback tests.
