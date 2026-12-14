# Browser E2E harness

`tests/e2e-browser.mjs` drives the real UI in Chromium. It needs a **throw-away backend** (it registers users, creates listings, pays, resets passwords ...),
a way to read the emails the backend "sent", and a fake payment gateway. `start-backend.sh` provides all three without touching your real database.

```bash
# one-time
cd frontend && npm ci && npm i -D playwright && npx playwright install chromium
# terminal 1: scratch backend (activate the backend's virtualenv first)
sh tests/harness/start-backend.sh
# terminal 2: the website (Vite proxies /api and /media to 127.0.0.1:8000)
npm run dev
# terminal 3: the tests
ADMIN_EMAIL=admin@e2e.test ADMIN_PASSWORD='Adm1n-Strong-Pass!7' SERVER_LOG=/tmp/mp-e2e/server.log GATEWAY_PAID_FILE=/tmp/mp-e2e/paid.txt BASE_URL=http://localhost:5173 npm run test:e2e
```
* **Emails:** the backend uses Django's console email backend; the suite reads the rendered messages from `SERVER_LOG` to follow confirmation and password-reset links.
* **Payments:** `e2e_server.py` replaces only the outbound HTTP call to eSewa/Khalti with an in-memory fake; the suite plays the customer by appending a payment reference to `GATEWAY_PAID_FILE`. The browser steps stub the gateway pages with Playwright routes. This proves the application logic, **not** that the real gateways accept your requests (see DEPLOYMENT.md §5).
* **Rate limits** are relaxed only in the scratch copy (`THROTTLE_*` variables).
* The API-level suite (`npm run test:api`) needs only a running backend with an admin account; it is also safe to point at this scratch backend.
