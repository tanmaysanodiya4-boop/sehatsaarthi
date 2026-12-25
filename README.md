# SehatSaarthi

> **Right hospital. Right cost. No confusion.**

A healthcare guide for Tier 2 / Tier 3 India, in Hindi and English. It helps a patient answer four questions: *What is wrong? Where should I go? What will it really cost? What do I do in an emergency?*

## Features

| Feature | What it does |
|---|---|
| **Saarthi AI** (`/assistant`, floating chat on every page) | Understands Hindi, English and Hinglish. Suggests the right specialist and how urgent it is. Does tasks too: "AIIMS Bhopal me diabetes ka ilaaj" opens that hospital, and it can open costs, comparisons and pages. A built-in safety check catches danger signs (chest pain, self-harm) before the AI answers. Guidance only, not a diagnosis. |
| **Asli Kharcha** (`/cost`) | Shows the *real* cost of treatment: the hospital bill plus travel, stay and food, and which government scheme can help. Change your choices, then press **Calculate**. |
| **Find care** (`/find-care`) | 5,340 hospital and clinic locations in Madhya Pradesh from OpenStreetMap, sorted by distance, with filters, a map and doctors. |
| **Compare** (`/compare`) | Compare up to **8 hospitals** side by side, with 4 charts: score, real cost vs distance, bill breakdown and a criteria radar. **Calculate Asli Kharcha** on any hospital opens its full real cost. |
| **Emergency** (`/emergency`) | One tap alerts your saved hospitals (up to 3) and the nearest ones. You can add a phone number so the hospital can call back; it is optional. Shows who accepted and a live ambulance ETA (distance ÷ 45 km/h). *Demo: hospitals are not connected yet. In a real emergency call 108.* |
| **Scan** (`/scan`) | Upload a lab report or hospital bill. Values are explained simply, and charges that look high are flagged. |
| **Health Book** (`/health`) | Short health guides in simple language. |
| **Plans** (`/premium`, `/partners`) | Free for patients. Premium (₹139/month, demo) gives 2 instant online doctor calls a month, a follow-up visit within 21 days for 39% of the first fee or less (the hospital turns it on, the patient shares two reports side by side), discounts set by partner hospitals, and visit requests at the top of their list. Patients rate a hospital after a visit. Trusted partners get a small, labelled boost in lists (one nearby partner can reach 3rd place, or 3 points in Compare, never in an emergency) and lose it when patients rate them badly. Hospitals can become partners for a fixed monthly fee to receive appointment requests. Patient details are shared only with consent. |
| **Hospital portal** (`/portal`) | Partner hospitals see patient requests, update prices and beds, and accept emergency alerts. |
| **Accounts** (`/signup`, `/login`) | Optional for patients. Separate paths for patients and hospital staff. A code sent by email confirms the address and resets a forgotten password. Hospitals get the portal only after our team approves them. |
| **Honest data** (`/trust`) | Every number says where it came from: real, modeled or demo. The model card shows the cost model's real accuracy. |

The side menu has a light / dark mode switch. The app also works on phones, can be installed as an app (PWA), and falls back to built-in demo data when offline.

## Tech

- **Frontend:** Next.js 15, React 19, Tailwind CSS, Recharts, Leaflet
- **Backend:** Next.js API routes, Supabase (Auth + Postgres with PostGIS for distance search)
- **AI:** Google Gemini for conversation, behind our own rule-based safety check and answer validator
- **ML:** Three small models of our own, trained with scikit-learn. One corrects the cost formula (gradient boosting, `ml/train.py`, synthetic data). One spots danger in a message and picks the department (`ml/triage`). It runs on the phone too, and can only add an alarm to the fixed safety rules, never cancel one. One works out what a user wants Saarthi to do (`ml/train_intent.py`). Accuracy and limits of all three are on `/trust`.

## Run it

```bash
npm install
npm run dev          # http://localhost:3000
```

Optional, for live data and AI, in `.env.local`: `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `GEMINI_API_KEY`. Without them, the app runs on the built-in demo data.

To send emails (signup codes, password reset, hospital requests), add `SMTP_USER` and `SMTP_PASS`. With Gmail, `SMTP_PASS` is a Google app password. Other providers also need `SMTP_HOST` and `SMTP_PORT`. Without these, accounts open at once without an email check and password reset is off.

To set up the database: `npm run db:migrate`, then `npm run db:seed-demo` (creates demo patient, admin and hospital accounts; set `ADMIN_ACCOUNT_PASSWORD` in `.env.local` first). For a demo, use the production build: `npm run build && npm start`.

## Honest limits

Hospital prices, doctors, ratings and scheme flags are **modeled or demo data**, not real quotes. Hospital locations are real (OpenStreetMap). Emergency dispatch and payments are demos. SehatSaarthi gives guidance, never a diagnosis.
