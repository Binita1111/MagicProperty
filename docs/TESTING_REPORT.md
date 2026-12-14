# Testing report

Every number below comes from a run of the delivered code. Nothing is reported as passed unless it was executed.

## Summary
| Layer | Command | Result |
|---|---|---|
| Django system checks | `python manage.py check` | no issues |
| Migration drift | `python manage.py makemigrations --check --dry-run` | no changes |
| Production audit | `python manage.py check --deploy` (DEBUG off, strong key, https URLs, SMTP set, docs off) | no issues |
| Backend tests | `python manage.py test` | **273 passed** |
| Frontend client vs live API | `npm run test:api` | **87 / 87 passed** |
| Browser E2E (Chromium) vs live API | `npm run test:e2e` | **57 / 57 passed** (repeated runs: 5 in a row green after test-timing fixes, then 3 in a row on the final suite) |
| Frontend compile | esbuild bundle of the whole app (stand-in for `vite build`) | no errors |
| Lockfile | `package.json` ↔ `package-lock.json` | consistent (the condition `npm ci` enforces) |

### Backend tests by module (273)
accounts 49 (auth, email confirmation, security matrix, mass assignment, JWT revocation, production guard, env-file behaviour, docs drift) · payments 53 (21 sandbox + 32 eSewa/Khalti/duplicate/reconcile/receipt) ·
chatbot 32 (providers, circuit breaker, retrieval, injection, usage, daily cap) · notifications 32 (email system, admin alerts, opt-out, channel setting) · locations 14 (reference data, seed commands, admin account) ·
estimation 13 · properties 12 · reviews 12 · inquiries 11 · projects 11 · recommendations 10 · documents 9 · services 8 · interest 4 · categories 3.

## How the integration suites work
* **API suite** (`frontend/tests/api-integration.mjs`): imports the *real* `src/lib/api.js` and runs it against a live Django server with a fresh database. It covers registration/login/logout/refresh, role-based access (buyer vs seller vs professional vs admin), the property life cycle with multi-photo upload and moderation, favorites, inquiries, service requests, reviews, notifications, recommendations, chatbot, documents (upload, content check, share, unshare, download bytes), cost estimation, construction projects with viewer/editor access, payments, admin management, reference data, email confirmation.
* **Browser suite** (`frontend/tests/e2e-browser.mjs`): drives the real React app in Chromium as seller, administrator and buyer. It also reads the *rendered emails* from the server log to follow confirmation and reset links. Payment round trips use a stubbed gateway page in the browser plus a fake gateway on the server side (only the outbound HTTP call is replaced; no application code is altered). The suite fails on any uncaught JavaScript error.
* Workflows covered end to end: registration → email confirmation; seller creates (2 photos), edits, admin approves/rejects with reason, public listing, owner removal; buyer favorites/inquiry/review; professional profile → admin verification → service request; document upload/download/share/delete; estimator (validation, breakdown, unpriced lines, history); construction project (stages, tasks, members); **eSewa and Khalti payments** (pay, abandon, forged redirect, duplicate, cancel-after-check, receipt, history); password reset by emailed link; opt-out of emails; admin users/reviews/categories/rates/products/stage templates; every navigation link; API failure → error + Retry; expired session → login.

## Defects the tests found (and that were fixed)
Real application defects found by running the suites: dashboard tabs had no route; estimator showed unpriced items as "0"; checkboxes did not respond until the server answered; deleting an in-use object returned HTTP 500; payment/estimate/project edge cases; login throttle could be bypassed with a forged `X-Forwarded-For`; blank `.env` values silently disabled email and pointed private documents at the working directory; decompression-bomb images were accepted; the Django admin and API schema were exposed; `NOTIFICATION_EXTRA_CHANNELS=` in the shipped `.env.example` disabled all notification emails. See `SECURITY_REPORT.md` and `COMPLETION_REPORT.md`.
Several test failures were **test mistakes** (races reading state before a request finished, ambiguous selectors, wrong expectations); they were corrected without weakening what is asserted, and flaky ones were stress-run repeatedly.

## What could NOT be tested here, and what that means
| Not run | Why | Consequence / what to do |
|---|---|---|
| `npm ci` and `vite build` | No network; the bundled `node_modules` contained Windows-only binaries | Compile was verified with esbuild and the lockfile checked, but run `npm ci && npm run build` yourself. |
| Tailwind CSS compilation, **visual layout and mobile responsiveness** | Tailwind's native engine unavailable | Behaviour is tested; **appearance on phones/tablets is not**. Open the site on a real phone before demonstrating. A static scan confirmed every custom colour class in the frontend is defined in `index.css`. |
| **Real eSewa and Khalti servers** | No network, no merchant credentials | Adapters follow the official documentation and are tested against mocked gateway responses (amounts, ids, statuses, forgery, duplicates, outages). **eSewa signature acceptance is unverified:** the example signatures in eSewa's public docs could not be reproduced with the documented algorithm and published test secret, so a real test checkout is required (`DEPLOYMENT.md` §5). `manage.py check_payment_gateways` probes reachability/credentials. |
| Real AI provider | No key | Request/response handling, both protocols, usage capture, breaker and fallback are tested with mocked responses; `manage.py check_chatbot` verifies a real key. |
| Real SMTP server | No mail server | Email rendering, content, opt-out, failure handling and background mode are tested with Django's in-memory outbox and the console log; `manage.py check_email` verifies SMTP. |
| PostgreSQL | No server | All tests use SQLite. Models use standard Django fields; `backup.sh`'s `pg_dump` branch is untested. Run `migrate` and the test suite once against PostgreSQL before launch. |
| Load/performance, penetration test by a third party, dependency vulnerability scan (`pip-audit`, `npm audit`) | Out of scope / no network | Recommended before a public launch. |

## Reproduce
```bash
cd backend && python manage.py test                       # 273 tests (needs only the backend requirements)
```
Browser suite: `frontend/tests/harness/README.md` (a throw-away backend with a fake gateway and a readable email log: `start-backend.sh`, then `npm run dev`, then `npm run test:e2e`). This is the exact path used to obtain the 57/57 result above.
API suite: `cd frontend && ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run test:api` against any development backend that has an administrator account (87 checks). Both live suites create throw-away users and data: **never run them against production data.**
