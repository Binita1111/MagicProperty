# Magic Property Backend

Django 5 + Django REST Framework + Simple JWT. SQLite for local development, PostgreSQL for production.
Full endpoint reference: **docs/API.md**. Live Swagger UI: `/api/docs/`.

## Modules
accounts · categories · properties (+favorites) · services · inquiries · **reviews · notifications · recommendations · chatbot · documents · estimation · projects · payments**

## Run locally (Windows PowerShell)
```powershell
cd magic_property
python -m venv venv
venv\Scripts\Activate.ps1          # if blocked: Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
pip install -r requirements\base.txt
copy .env.example .env             # then put a long random value in SECRET_KEY
python manage.py migrate
python manage.py seed_categories
python manage.py seed_project_stages
python manage.py seed_demo         # optional demo users/properties/providers for the frontend
python manage.py createsuperuser
python manage.py runserver
python manage.py test              # expect: OK
```
Upgrading an existing database: just run `python manage.py migrate` (new migrations only add tables and one `features` column on properties).

## Environment variables (.env)
See `.env.example` (every variable is documented there). Key ones: `SECRET_KEY`, `DEBUG`, `ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, `DB_*` (PostgreSQL), `PRIVATE_MEDIA_ROOT`, `AI_PROVIDER/AI_API_KEY/AI_MODEL`, `PAYMENT_MODE/PAYMENT_WEBHOOK_SECRET`. Comments in `.env` must be on their own line.

## Things an administrator must set up (nothing is pre-filled)
- **Cost rates** (`/admin/` → Cost rates, or `/api/estimates/rates/`): the system ships **no prices**. Each rate needs a source and effective date.
- **Document categories** and any contract templates (admin uploads with `is_template`).
- **Payment products** and prices. Payments run in sandbox only; no live gateway exists yet.
- **Stage templates**: edit the default 18 construction stages (durations/checklists are generic starting points).
- **AI chatbot** (optional): set `AI_PROVIDER=anthropic`, `AI_API_KEY`, `AI_MODEL`. Without them the chatbot answers with a safe fallback.

## Deploy to a Linux VPS (after everything works locally)
1. Install: `python3 python3-venv postgresql nginx`. Create a database and user in PostgreSQL.
2. Copy the project to `/srv/magic_property`, create a venv, `pip install -r requirements/production.txt`.
3. Create `.env` with `DEBUG=False`, a new random `SECRET_KEY`, your `ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS` (your frontend URL), `CSRF_TRUSTED_ORIGINS`, all `DB_*`, and `PRIVATE_MEDIA_ROOT=/srv/magic_private` (outside the code folder, owned by the app user, mode 700).
4. `python manage.py migrate && python manage.py collectstatic --noinput && python manage.py createsuperuser`
5. Gunicorn under systemd: `deploy/magicproperty.service.example`. Nginx + HTTPS (certbot): `deploy/nginx.conf.example`. Do **not** expose the private documents folder in Nginx.
6. Verify: run `DEBUG=False python manage.py check --deploy` (should report no issues).
7. Back up PostgreSQL (`pg_dump`, nightly) **and** the `media/` and private documents folders.

## Security notes
Role checked on the server; object-level permissions on every record; uploads validated by type, size and content; private documents served only through an authenticated endpoint; throttling on auth, chatbot, downloads and webhooks; payment success accepted only from signed, de-duplicated, amount-checked webhooks; no card data stored; secrets only from environment; HTTPS/HSTS/secure cookies enforced when `DEBUG=False`.

## Not in git
`.env`, `db.sqlite3`, `media/`, `private_media/`, `venv/` are in `.gitignore`.

## Known limitations
Districts/municipalities are plain text (no Nepal location table yet). Email notifications are off by default (console email backend until SMTP is configured). Only a sandbox payment provider exists; eSewa/Khalti adapters are future work (`apps/payments/providers/`). Recommendations are rule-based by design (replaceable engine).

## Frontend
The React app lives in `../frontend` (see its README). In development it proxies `/api` and `/media` to this server; for a separately hosted frontend add its URL to `CORS_ALLOWED_ORIGINS`.
