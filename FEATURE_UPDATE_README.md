# MagicProperty: Interest Registration and Roadmap Update

This update adds the original prototype's **Register your interest** and **See the roadmap** features.

## What changed

### Backend
- Added `apps.interest` with an `InterestRegistration` database model.
- Added public `POST /api/interest/` for visitor/member submissions.
- Restricted listing, retrieval and status management to platform administrators.
- Added Django admin management for registrations.
- Added API tests for public submission, validation and admin access.

### Frontend
- Added a shared dark-blue prototype-inspired invitation banner.
- Added `/register-interest` with a form connected to Django.
- Added `/roadmap` with the P0–P6 platform stages.
- Added links to the footer and homepage feed.
- Kept the public marketplace feed accessible without login.
- Hid the Add Listing header action and Composer for buyers/visitors; seller/provider/admin permissions determine creation options.
- The account menu displays username when present, otherwise first and last name, and only falls back to the email prefix.

## Apply the update

1. Extract this project and configure `backend/.env` using `backend/.env.example`.
2. Open a terminal in `backend` and activate your existing Python environment.
3. Run:

   ```bash
   python manage.py migrate
   python manage.py check
   python manage.py test apps.interest
   ```

4. Start Django using your usual command.
5. Open another terminal in `frontend`, install dependencies if needed, and run:

   ```bash
   npm install
   npm run dev
   ```

6. Open `/register-interest`, submit a test registration, and check Django Admin → Interest Registrations.
7. Open `/roadmap` to view the platform stages.

## API

- `POST /api/interest/` — public interest submission.
- `GET /api/interest/` — platform-admin only.
- `GET /api/interest/{id}/` — platform-admin only.
- `PATCH /api/interest/{id}/` — platform-admin only; use to update the registration status.

New submissions always start with status `new`. Available admin statuses are `new`, `contacted`, `converted` and `closed`.

## Important

- Existing property, service, professional, account and marketplace models are not replaced.
- The roadmap labels P2–P6 as planned; it does not claim these future features are already implemented.
- The uploaded source archive contained a local SQLite database and a backend `.env`; neither is included in this clean updated source archive. Keep your original local database and secrets safe. Apply the migration to your own database.
