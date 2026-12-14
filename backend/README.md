# MagicProperty backend

Django 5 + Django REST Framework + Simple JWT. SQLite for local development, PostgreSQL for production.
Endpoint reference: **docs/API.md** (Swagger at `/api/docs/` in development). Reports: `../docs/` (testing, security, completion).

## Modules
accounts · categories · **locations** · properties (+favorites) · services · inquiries · reviews · notifications (in-app + email) · recommendations · chatbot · documents · estimation · projects · **payments (eSewa, Khalti, sandbox)**

## Run locally
```bash
cd backend
python -m venv venv && source venv/bin/activate          # Windows: venv\Scripts\activate
pip install -r requirements/base.txt
cp .env.example .env                                       # Windows: copy .env.example .env   (any SECRET_KEY text works in development)
python manage.py migrate
python manage.py seed_initial_data                         # categories, 77 districts + cities, document categories, construction stages
ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='a-long-unique-passphrase' python manage.py ensure_admin   # or run it without ADMIN_PASSWORD to be prompted
python manage.py check_initial_data                        # verifies the result; exits with an error if something is missing
python manage.py runserver                                 # http://127.0.0.1:8000
python manage.py test                                      # expect: OK
```
Optional, **development only**: `python manage.py seed_demo` (demo users with a *published* password; it refuses to run when `DEBUG=False`) and `python manage.py seed_initial_data --demo` (clearly labelled **illustrative** cost rates and example payment products).

Upgrading an existing database: `python manage.py migrate`, then `python manage.py seed_initial_data` (never deletes or overwrites; safe to repeat).

## Management commands
| Command | Purpose |
|---|---|
| `seed_initial_data [--demo]` | Runs `seed_categories`, `seed_project_stages`, `seed_locations`, `seed_document_categories`; `--demo` adds `seed_demo_pricing`; creates the admin if `ADMIN_EMAIL`+`ADMIN_PASSWORD` are set |
| `ensure_admin` | Create/repair the administrator. **No default password**; validated; never printed |
| `check_initial_data` | Verifies reference data, the dropdown endpoints, an active admin and foreign-key integrity |
| `check_email you@example.com` | Sends a real test email with the current SMTP settings |
| `check_chatbot` | One tiny request to the configured AI provider |
| `check_payment_gateways` | Probes eSewa/Khalti connectivity and credentials (no money moves) |
| `reconcile_payments` | Cron job: settles customers who paid but never returned; expires abandoned payments |
| `check --deploy` | Django's production audit plus MagicProperty's own checks (weak key, console email, http URLs, demo accounts ...) |

## Environment variables
Every variable is documented in `.env.example`; a test fails if the code reads a variable that is not listed there. A **blank** value (`NAME=`) means "use the default". Comments must be on their own line.
Groups: core/security · database · files · email · AI chatbot · payments · logging. Production values and rationale: `../DEPLOYMENT.md`.

## What an administrator still has to decide (nothing is invented)
- **Cost rates** (Dashboard → Cost rates): the system ships no real prices. Every rate needs a source and effective date.
- **Payment products and prices** (Dashboard → Products).
- **Gateway credentials**: `ESEWA_*` / `KHALTI_SECRET_KEY` for real payments; `AI_*` for the AI chatbot; `EMAIL_*` for real email.
- The seeded municipality list is partial (well-known urban municipalities). Districts are complete (77).

## Security summary
Roles enforced on the server · object-level permissions · mass-assignment safe serializers · uploads validated by type, size, content and pixel count · private documents only via an authenticated endpoint · throttling (login, chatbot, downloads, webhooks) with proxy-safe client identification · payment success accepted only after server-to-server gateway verification · no card data stored · secrets only from the environment · the server refuses to start in production with a weak `SECRET_KEY`/wildcard hosts · HTTPS/HSTS/secure cookies when `DEBUG=False`. Details: `../docs/SECURITY_REPORT.md`.

## Not in git
`.env`, `db.sqlite3`, `media/`, `private_media/`, `venv/`, `staticfiles/`.

## Known limitations
See `../docs/COMPLETION_REPORT.md` → "Remaining limitations". Headlines: live payments and live AI/SMTP are implemented but unverified without real credentials; the eSewa signature in particular must be confirmed against eSewa's test server (`check_payment_gateways`, then one test checkout); recommendations are rule-based by design.

## Frontend
`../frontend` (see its README). In development it proxies `/api` and `/media` to this server; for a separately hosted frontend add its URL to `CORS_ALLOWED_ORIGINS`.
