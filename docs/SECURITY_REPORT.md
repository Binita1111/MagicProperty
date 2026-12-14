# Security report

Scope: the Django API, the React app's handling of data and tokens, uploads, payments, email, configuration and deployment files, as they exist in this delivery.
Method: reading every view/serializer touching auth, uploads, payments and settings; pattern searches; an **authorization matrix generated from the OpenAPI schema** (every operation probed
as anonymous, buyer and administrator); targeted attack tests; and a production-start test of the configuration guard. Each fixed finding has an automated regression test.
This is a developer-performed review, **not** a third-party penetration test.

## Findings fixed in this delivery
| # | Severity | Finding | Fix | Proof |
|---|---|---|---|---|
| 1 | **High** | **Login/auth throttle could be bypassed.** Behind nginx, DRF identified clients by the whole `X-Forwarded-For` header, so an attacker sending a different fake prefix on each request was never limited. | `NUM_PROXIES` (`TRUSTED_PROXY_COUNT`, default 1): only the address nginx appended is trusted. | `ThrottleSpoofingTests`: 25 forged attempts unthrottled without the setting, 429 with it |
| 2 | **High** | **A blank `NAME=` line in `.env` overrode safe defaults.** `PRIVATE_MEDIA_ROOT=` (blank in the shipped example) made private documents resolve to the process's *current directory*; `EMAIL_BACKEND=` broke email; `NOTIFICATION_EXTRA_CHANNELS=` silently disabled all notification emails. | A settings-wide rule: a blank value means "not set". Example file corrected. | `test_env_example` loads settings with the example's exact values and with every variable blank |
| 3 | **High** | A production server could run with a **placeholder/short `SECRET_KEY`** (it signs every login token) or `ALLOWED_HOSTS=*`. | `wsgi.py`/`asgi.py` refuse to start and print the reason; `check --deploy` adds errors/warnings. | `ProductionGuardTests` + real start-up runs (weak key refused, strong key boots) |
| 4 | Medium | The fast **MD5 test hasher was enabled by `"test" in sys.argv`**: any process with a stray "test" argument would hash passwords with MD5. | Only for exactly `manage.py test`; the production guard also refuses MD5. | settings executed with five argv shapes |
| 5 | Medium | **Public API schema and Swagger page** handed strangers a map of every endpoint. | `API_DOCS_ENABLED` (on in development, off by default in production). | matrix test, docs tests |
| 6 | Medium | **Image uploads had no pixel limit**: a small file could decompress to gigabytes (decompression bomb); format was trusted from the extension. | Format allow-list via Pillow + `MAX_IMAGE_PIXELS` (40 MP). | 7000x7000 PNG (far below the 5 MB size limit) refused; SVG/GIF/fake images refused |
| 7 | Medium | `seed_demo` creates users, **including an administrator, with a published password**, and nothing stopped it running on a live server. | Refuses unless `DEBUG=True`/`--force`; `check --deploy` errors if demo accounts exist. | `DemoSeedGuardTests`, `ProductionGuardTests` |
| 8 | Medium | With no SMTP configured in production, **emails (including password-reset and confirmation links) are printed into the server log.** | `check --deploy` warning W001; `check_email` command; documented. | `test_console_email_in_production_is_flagged` |
| 9 | Medium | Deleting an in-use category/product returned **HTTP 500** (unhandled `ProtectedError`). | Central handler returns 409 with guidance. | payments/categories tests |
| 10 | Low | Password-reset request returned a 500 when the mail server failed, **only for registered addresses**, revealing which accounts exist. | The email layer never raises; identical response for every address. | `test_smtp_failure_does_not_break_or_reveal_account` |
| 11 | Low | Django admin site at the fixed path `/admin/`. | `ADMIN_URL` setting + nginx example. | settings test |
| 12 | Low | Rate-limit counters and the AI breaker were per-process (multiplied by the worker count). | Optional shared cache: `REDIS_URL`. | documented |
| 13 | Info | Password reset sent no notice; changes were not emailed. | Security emails always sent (they ignore the opt-out); refresh tokens revoked. | `SecurityEmailTests` |

## Reviewed and found sound (with the evidence)
| Area | Result |
|---|---|
| **Authorization matrix** (144 operations x anonymous / buyer / admin) | No 5xx on garbage input. Anonymous reaches only an explicit allow-list (login, register, public listings, reviews, locations, payment methods/products, callback, interest form); a buyer can write only to their own resources; every admin/moderation endpoint is 403 for buyer, seller and professional. Encoded as permanent regression tests that fail if a new endpoint is accidentally public. |
| Object-level access (IDOR) | Documents, estimates, conversations, projects, inquiries, payments and notifications are owner-scoped (404 for others); verified by API and Django tests. |
| Mass assignment | Registration cannot set staff/superuser/verified/admin; profile update cannot escalate; sellers cannot approve or reassign listings; providers cannot self-verify; reviews cannot be created hidden or in someone else's name; project status/owner and payment amount/status are server-controlled. |
| Passwords | Django PBKDF2 in production; validators enforced at registration, change, reset and admin creation. |
| JWT | 30-minute access, 7-day rotating refresh with blacklist; logout, password change/reset and deactivation revoke access immediately (tested); forged or wrong-type tokens rejected. |
| SQL injection | ORM only; no `raw()`, `extra()` or `cursor()` in application code. |
| XSS | No `dangerouslySetInnerHTML`/`innerHTML`/`eval` in the frontend; React escapes output; HTML emails use auto-escaping (tested with `<script>`); a CSP is provided for nginx. |
| CSRF | The API uses bearer tokens (not cookies), so classic CSRF does not apply; the Django admin keeps CSRF protection; `CSRF_TRUSTED_ORIGINS` is configurable. |
| CORS | Explicit origin list, credentials off; none needed when site and API share a domain. |
| File uploads | Extension allow-list + magic-byte check + size cap for documents; random on-disk names; delivered only as attachment with `nosniff`/`no-store` via an authenticated view; the private folder is never web-served. |
| Payments | Success only after server-to-server verification; amount/uuid/product cross-checks; duplicate prevention; one gateway transaction id can settle one payment (database constraint); forged redirects and tampered `data` cannot settle; fixed callback redirect target (no open redirect); secrets only from the environment and never sent to the browser (tested); cancel asks the gateway first; the reconcile job recovers late payments. |
| Secrets | No secrets in source; `.env` is git-ignored; the `.env` in the upload held only placeholders; diagnostics, commands and responses never echo keys (tested). |
| Debug in production | `DEBUG` defaults to False; HTTPS redirect, HSTS and secure cookies when off; `check --deploy` is clean for a proper configuration. |
| Brute force | `auth` throttle (20/min per client) verified, including against header forging. |

## Residual risks and recommendations
* **Tokens live in `localStorage`** (existing architecture). Any XSS would expose them. Mitigations present: no HTML-injection sinks, React escaping, the provided CSP. Moving the refresh token to an `HttpOnly` cookie is a larger change and was not made.
* **No two-factor authentication and no per-account lockout** (limits are per client IP). Consider both for administrator accounts, and restrict your `ADMIN_URL` by IP in nginx.
* **eSewa request signing is unverified against eSewa's live test server** (documented algorithm; the published examples did not reproduce). Verify before enabling (`DEPLOYMENT.md` section 5). The Khalti and status/lookup flows are likewise untested against the real services.
* **Dependencies were not scanned** (no network). Run `pip-audit` and `npm audit` before launch and keep them updated.
* **No malware scanning** of uploaded documents; files are only ever downloaded as attachments by authorised users.
* **Data at rest** (database/backup encryption) and **server hardening** (firewall, SSH, automatic updates) are outside this codebase; see `DEPLOYMENT.md`.
* Account enumeration is inherent in registration ("email already exists"); login and password-reset responses are uniform.
* Rate limits need a shared cache (`REDIS_URL`) to be exact across several gunicorn workers.
* A professional third-party penetration test is recommended before handling real payments.
