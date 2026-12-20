# SehatSaarthi Data Trust Layer (`/db`)

Postgres + PostGIS schema, provenance model, row-level security, and ingestion pipeline for **Bhopal & Tier 2/3 Madhya Pradesh**.

## Core Trust Principles

1. **Row-Level Provenance:** Every row in every data table carries:
   - `source_id` (`FK -> sources.id`)
   - `provenance` (`'official' | 'osm' | 'derived' | 'modeled' | 'demo'`)
   - `confidence` (`0.0` to `1.0`)
   - `verified_at` (`TIMESTAMPTZ`, nullable)
   - `notes` (`TEXT`)
2. **Unknown ≠ False:** Unverified fields such as `pmjay_empanelment.empanelled`, `accreditations.status`, or `facility_services.available` remain `NULL` (`"unknown"`) until verified against an official registry or reviewed in Admin.
3. **Strict Public Read / Server-Only Writes:** `anon` and `authenticated` roles can only `SELECT` reference tables and invoke read-only PostGIS RPCs. All writes (`data_reports`, `admin_audit_log`, ingestion) run server-side with `SUPABASE_SERVICE_ROLE_KEY`.

---

## Entity-Relationship Diagram

```mermaid
erDiagram
    sources ||--o{ states : cites
    sources ||--o{ districts : cites
    sources ||--o{ cities : cites
    sources ||--o{ facilities : cites
    sources ||--o{ hbp_rates : cites
    sources ||--o{ treatments : cites

    states ||--o{ districts : contains
    districts ||--o{ cities : contains
    districts ||--o{ facilities : hosts
    cities ||--o{ facilities : locates

    facilities ||--o{ facility_services : offers
    facilities ||--o{ departments : houses
    facilities ||--o{ doctor_affiliations : rosters
    doctors ||--o{ doctor_affiliations : practices_at
    facilities ||--o{ accreditations : holds
    facilities ||--o| pmjay_empanelment : participates
    facilities ||--o| quality_scores : scored_by
    facilities ||--o| patient_ratings_demo : demo_rated
    facilities ||--o{ facility_procedure_prices : prices
    facilities ||--o{ price_history : tracks
    facilities ||--o{ data_reports : reported_on

    treatments ||--o{ treatment_hbp_map : mapped_to
    hbp_rates ||--o{ treatment_hbp_map : benchmarks
    treatments ||--o{ facility_procedure_prices : estimated_for
    treatments ||--o{ cost_records : simulates

    cities ||--o{ cost_records : occurs_in
    care_level_capabilities }o--|| sources : documented_in
    pricing_assumptions }o--|| sources : documented_in
    conditions }o--|| sources : drafted_from
```

---

## Database Scripts

- `npm run db:check` — Verify Postgres + PostGIS connectivity and Supabase REST auth (`db/check-connection.ts`).
- `npm run db:schema` — Apply idempotent `db/schema.sql` and `db/rls.sql` and audit tables, PostGIS index, RLS policies, and RPC functions (`db/apply-schema.ts`).
- `npm run db:migrate` — Apply `/db/migrations/auth.sql` and `/db/migrations/portal.sql` (profiles, claims, reports, emergency alerts, live availability, price overrides, RLS, and PostGIS/atomic RPCs).
- `npm run db:seed-demo` — Seed 5 demo Supabase Auth accounts (1 patient, 1 admin, 3 hospital staff in Bhopal / Tier 2 / Tier 3) and mark their 3 facilities as `hospital_verified`.
- **Email Confirmation Note:** Demo accounts use auto-confirmed emails for judging convenience. In production, enable **Confirm email** under **Supabase Dashboard → Authentication → Providers → Email**.
