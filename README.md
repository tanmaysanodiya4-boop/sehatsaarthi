# SehatSaarthi

> **Right hospital. Right cost. No confusion.**

A healthcare guide for Tier 2 / Tier 3 India, in Hindi and English. It helps a patient answer four questions: *What is wrong? Where should I go? What will it really cost? What do I do in an emergency?*

## Features

| Feature | What it does |
|---|---|
| **Saarthi AI** (`/assistant`, floating chat on every page) | Understands Hindi, English and Hinglish. Suggests the right specialist and how urgent it is. A built-in safety check catches danger signs (chest pain, self-harm) before the AI answers. Guidance only, not a diagnosis. |
| **Asli Kharcha** (`/cost`) | Shows the *real* cost of treatment: the hospital bill plus travel, stay, food and lost wages, and which government scheme can help. Change your choices, then press **Calculate**. |
| **Find care** (`/find-care`) | 14,889 hospital and clinic locations from OpenStreetMap, sorted by distance, with filters, a map and doctors. |
| **Compare** (`/compare`) | Compare up to **8 hospitals** side by side, with 4 charts: score, real cost vs distance, bill breakdown and a criteria radar. **Calculate Asli Kharcha** on any hospital opens its full real cost. |
| **Emergency** (`/emergency`) | One tap alerts your saved hospitals (up to 3) and the nearest ones. Shows who accepted and a live ambulance ETA (distance ÷ 45 km/h). *Demo: hospitals are not connected yet. In a real emergency call 108.* |
| **Scan** (`/scan`) | Upload a lab report or hospital bill. Values are explained simply, and charges that look high are flagged. |
| **Health Book** (`/health`) | Short health guides in simple language. |
| **Plans** (`/premium`, `/partners`) | Free for patients. Premium (₹199/month, demo) gives an instant online doctor and longer calls. Hospitals can become partners for a fixed monthly fee to receive appointment requests. Patient details are shared only with consent. |
| **Hospital portal** (`/portal`) | Partner hospitals see patient requests, update prices and beds, and accept emergency alerts. |
| **Honest data** (`/trust`) | Every number says where it came from: real, modeled or demo. The model card shows the cost model's real accuracy. |

The app also works on phones, can be installed as an app (PWA), and falls back to built-in demo data when offline.

## Tech

- **Frontend:** Next.js 15, React 19, Tailwind CSS, Recharts, Leaflet
- **Backend:** Next.js API routes, Supabase (Auth + Postgres with PostGIS for distance search)
- **AI:** Google Gemini for conversation, behind our own rule-based safety check and answer validator
- **ML:** Gradient Boosting cost model (scikit-learn, `ml/train.py`) trained on 7,000 synthetic records (R² 0.86). Accuracy and its limits are published on `/trust`.

## Run it

```bash
npm install
npm run dev          # http://localhost:3000
```

Optional, for live data and AI, in `.env.local`: `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `GEMINI_API_KEY`. Without them, the app runs on the built-in demo data.

To set up the database: `npm run db:migrate`, then `npm run db:seed-demo` (creates demo patient, admin and hospital accounts). For a demo, use the production build: `npm run build && npm start`.

## Honest limits

Hospital prices, doctors, ratings and scheme flags are **modeled or demo data**, not real quotes. Hospital locations are real (OpenStreetMap). Emergency dispatch and payments are demos. SehatSaarthi gives guidance, never a diagnosis.
