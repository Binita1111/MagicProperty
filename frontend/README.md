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

Detail URLs use the database id (`/property/12`); `P012 / S004 / PR002` are display codes only.
Roles are chosen at sign-up: buyers browse and contact; sellers post properties; professionals create a profile then list services.
New properties start as **pending** and appear publicly after an admin approves them (dashboard → Moderation, or Django admin).

## Production
Set `VITE_API_URL=https://api.yourdomain.com/api` and `VITE_SITE_URL=https://yourdomain.com`, add the site URL to `CORS_ALLOWED_ORIGINS` in the backend `.env`, then `npm run build` (it also regenerates `sitemap.xml` from the live API) and serve `dist/` with SPA fallback to `index.html`.

## Not in the UI yet
Backend modules without a screen: chatbot, documents, cost estimation, construction projects, payments, recommendations. The old "Users" and "Communities" feeds were removed (no public user listing or community model exists in the backend).
