# Magic Property Backend — Audit and Improvement Report

Audit basis: the uploaded `magic_property_updated.zip` archive.

## Verification results

- Django automated test suite: **136 tests passed**.
- `python manage.py check`: passed with no issues.
- `python manage.py check --deploy`: passed with no issues when run with `DEBUG=False`, a strong temporary audit secret, and local allowed hosts.
- `python manage.py makemigrations --check --dry-run`: no model changes detected; no migration required for this audit.
- `python manage.py spectacular --file schema.yml --validate`: passed.
- Python compilation check (`compileall` for `apps` and `config`): passed.

## Changes made

### Inquiries

- Closed inquiries are now terminal: a seller cannot respond after the buyer or seller closes an inquiry.
- Added a model-level guard in `PropertyInquiry.mark_responded` as a second protection for other code paths and concurrent updates.
- Added 11 API tests for creation, authentication, buyer/seller visibility, sent/received boxes, notifications, response permissions, closure, and the closed-inquiry restriction.

### Accounts and authentication

- Logout now verifies that the supplied refresh token belongs to the authenticated user before blacklisting it. This prevents one logged-in user from invalidating another user's refresh token.
- Password changes and password resets now blacklist the user's outstanding refresh tokens, requiring a fresh login on other sessions.
- Added throttling to password-reset confirmation.
- Added tests for cross-user logout prevention and refresh-token revocation after password changes and password resets.

### Services

- Inactive provider-type categories can no longer be assigned to provider profiles.
- Inactive categories can no longer be assigned to service listings.
- Public provider and listing results now exclude accounts that administrators have deactivated.
- New service requests are rejected if the listing's provider account is inactive.
- Added tests for inactive categories and deactivated provider accounts.

### Reviews

- Rating summaries are now cached on each model instance so the average and count serializer fields do not repeat the same aggregate query.
- The rating helper now explicitly accepts only Property and ServiceProvider objects instead of guessing based on a class name.
- Added tests for duplicate provider reviews, hidden provider reviews, and rating-summary query reuse.

### API documentation

- Regenerated and validated `schema.yml`.

## Deployment and product limitations to address separately

- Payment integration is sandbox-only. Live eSewa/Khalti gateway adapters and production payment verification are not implemented.
- Email delivery uses Django's console email backend until SMTP is configured.
- AI assistant functionality requires a configured supported provider, API key, and model; otherwise it uses its fallback response.
- Production deployment still requires the operator to create a private `.env` file from `.env.example`, set a strong unique `SECRET_KEY`, `DEBUG=False`, correct `ALLOWED_HOSTS`, production database credentials, HTTPS origins, a webhook secret, and a private document storage directory outside the public media directory.
- The audit does not certify a live VPS, DNS, TLS certificate, database backup, or external payment/AI/email provider configuration.

## Packaging hygiene

The distributed ZIP intentionally excludes the local `.env`, SQLite development database, virtual environment, Python bytecode, and cache directories. Keep real secrets and local data out of source archives and shared repositories.
