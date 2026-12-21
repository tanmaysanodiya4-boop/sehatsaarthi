# SehatSaarthi

> **"Right hospital. Right cost. No confusion."**

AI-Powered Smart Healthcare Navigator & Intelligent Medical Cost Optimization Platform for Tier 2 / Tier 3 India.

## Core Capabilities
- **AI Healthcare Assistant (EN / Hindi / Hinglish):** Voice & text symptom-to-specialty triage with urgency detection and 108 emergency routing (strictly non-diagnostic).
- **Explainable Cost Estimator & Scheme Optimizer:** Itemized cost breakdowns, P10–P90 ranges, PM-JAY / CGHS coverage simulation, and Jan Aushadhi generic medicine savings. Model error vs a simple formula is published on `/trust#model-card` (numbers come from `public/model/metrics.json`); data provenance is in `docs/DATA_SOURCES.md` (`npm run docs:sources`).
- **Smart Hospital & Doctor Discovery:** OpenStreetMap facility locations across Madhya Pradesh (30 demo hospitals offline) with Leaflet maps, demo doctor rosters, and Transparency Scores.
- **Hospital Comparison & Decision Support:** Side-by-side comparison with user-weighted Cost / Distance / Quality ranking and plain-language rationale.
- **Bill Shield (OCR & Overcharge Auditor) & Report Summarizer:** Client-side OCR extraction, line-item overcharge/fraud detection against Tier-2/3 benchmarks, and lab report red-flag summaries.
- **Zero-Leak Privacy Shield & Health Plan:** Local PII redaction before processing, consent-gated local health vault, checklists, expense tracking, and reminders.
- **Admin & Hospital Portal:** Role-based Supabase Auth (`/login`, `/signup`, `/account`, `/hospital/register`, `/portal`, `/admin/claims`), live ER/bed freshness, Hospital-reported procedure prices, and prototype Emergency Alerts (`/emergency`).

## Supabase Auth & Email Confirmation Setup
1. Set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `DATABASE_URL` in `.env.local`. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (public anon key only; never expose service role keys to the browser) to enable browser Supabase Realtime subscriptions alongside the built-in 5s polling fallback.
2. Run `npm run db:migrate` and `npm run db:seed-demo` to create demo accounts (`patient`, `admin`, and 3 `hospital_staff` portals).
3. **Email Confirmation Toggle:** For hackathon/demo testing, **Email Confirmation is OFF** (or auto-confirmed via demo setup). To turn it **ON** for production: open **Supabase Dashboard → Authentication → Providers → Email → Enable "Confirm email"**, save changes, and configure SMTP / redirect URLs for `/login`.
