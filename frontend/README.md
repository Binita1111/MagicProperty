# MagicProperty frontend (React + Vite + Tailwind)

Talks to the Django REST API in `../backend` (or wherever you deploy it). No mock data.

## Run (development)
```bash
# 1. backend (separate terminal) — see backend/README.md
python manage.py migrate && python manage.py seed_categories && python manage.py seed_demo
python manage.py runserver            # http://127.0.0.1:8000

# 2. frontend
cp .env.example .env.local            # Windows: copy .env.example .env.local
npm install
npm run dev                           # http://localhost:5173  (Vite proxies /api and /media to Django)
```
Demo logins after `seed_demo` (password `DemoPass#2026`): `admin@demo.np`, `buyer@demo.np`, `seller1@demo.np`, `pro1@demo.np`.

## What is wired to the API
| Screen | Endpoints |
|---|---|
| Sign up / log in / log out / forgot + reset password | `/auth/register, login, token/refresh, logout, password/*` |
| Feed (All · Properties · Services · Professionals), search, filters, sort, load more | `/properties/`, `/services/listings/`, `/services/providers/`, `/categories/` |
| Detail pages (+ SEO/JSON-LD) | `/properties/{id}/`, `/services/listings/{id}/`, `/services/providers/{id}/` |
| Create property (+photo) / professional profile / service | `POST /properties/`, `/properties/{id}/images/`, `/services/providers/`, `/services/listings/` |
| Save (favourite) properties | `/properties/{id}/favorite/`, `/favorites/` |
| Inquiries (send, reply, close) | `/inquiries/` |
| Service requests (send, accept, reject, complete, cancel) | `/services/requests/` |
| Reviews | `/reviews/` |
| Notifications + bell badge | `/notifications/` |
| Dashboard: my listings, status changes, account, password | `/properties/?mine=true`, `/services/*?mine`, `/auth/me/` |
| Admin moderation (approve/reject properties, verify professionals) | `/properties/{id}/approve|reject/`, `/services/providers/{id}/verify/` |
| Edit / remove own property (multi-photo, remove photos) | `PATCH/DELETE /properties/{id}/`, `/properties/{id}/images/` |
| **Recommendations** (`/recommendations`) | `/recommendations/properties/`, `/recommendations/providers/` |
| **AI Assistant** (`/assistant`) | `/chatbot/conversations/`, `/chatbot/conversations/{id}/messages/` |
| **Documents** (`/documents`) | `/documents/`, `/documents/{id}/download|share|unshare/`, `/documents/categories/` |
| **Cost Estimator** (`/estimator`) | `/estimates/`, `/estimates/rates/` |
| **Construction projects** (`/projects`, `/projects/:id`) | `/projects/`, `/projects/{id}/members/`, `/projects/stages/{id}/`, `/projects/tasks/{id}/` |
| **Payments** (`/payments`) | `/payments/products/`, `/payments/`, `/payments/{id}/verify|cancel/` |
| **Admin dashboard** (`/dashboard/<tab>`: overview, users, reviews, categories, doc-categories, rates, stage-templates, products, all-payments) | `/admin/stats/`, `/admin/users/`, `/reviews/{id}/hide|unhide/`, `/categories/`, `/documents/categories/`, `/estimates/rates/`, `/projects/templates/`, `/payments/products/` |

Detail URLs use the database id (`/property/12`); `P012 / S004 / PR002` are display codes only.
Roles are chosen at sign-up: buyers browse and contact; sellers post properties; professionals create a profile then list services.
New properties start as **pending** and appear publicly after an admin approves them (dashboard → Moderation, or Django admin).

## Production
Set `VITE_API_URL=https://api.yourdomain.com/api` and `VITE_SITE_URL=https://yourdomain.com`, add the site URL to `CORS_ALLOWED_ORIGINS` in the backend `.env`, then `npm run build` (it also regenerates `sitemap.xml` from the live API) and serve `dist/` with SPA fallback to `index.html`.

## Toolkit modules
`/tools` links to Recommendations, AI Assistant, Documents, Cost Estimator, Projects and Payments. Each page uses the shared `ToolShell` frame
(`src/components/ToolsNav.jsx`). All admin catalogues (categories, doc categories, cost rates, stage templates, payment products) use one schema-driven
component, `src/components/Crud.jsx`, so validation, confirmations and error handling are identical everywhere.

Honest limits you should know about:
* **Payments** support eSewa and Khalti (plus the built-in sandbox). The page redirects exactly as the server instructs (signed form POST for eSewa, redirect for Khalti), and the result page shows the status the *server* verified with the gateway. The browser can never mark a payment successful. Live gateways are unverified until you test with real sandbox credentials (see `../DEPLOYMENT.md`).
* **AI Assistant** answers with a clearly-labelled fallback until `AI_PROVIDER`/`AI_API_KEY`/`AI_MODEL` are set in the backend `.env` (`python manage.py check_chatbot` verifies them).
* A paid product records the payment and receipt only; nothing is "featured" automatically yet (the backend has no fulfilment handler).

The old "Users" and "Communities" feeds were removed (no public user listing or community model exists in the backend).

## Tests
```bash
# backend running on :8000 with an admin account (see ../README.md)
ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=... npm run test:api    # real src/lib/api.js client vs the live API (87 checks)

npm i -D playwright && npx playwright install chromium               # one-time, for the browser test
BASE_URL=http://localhost:5173 ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run test:e2e   # real UI in Chromium (57 checks)
```
Both create throw-away users and data: run them against a development database only.
