# Magic Property API reference

Interactive docs (Swagger, generated from the code): `/api/docs/`, raw schema: `/api/schema/`. **These two URLs are enabled in development and disabled in production** unless `API_DOCS_ENABLED=True` (they list every endpoint).

## Conventions
- **Auth:** `Authorization: Bearer <access_token>` (get tokens from `POST /api/auth/login/`). "Public" = no token needed.
- **Pagination:** lists return `{"count", "next", "previous", "results"}`; use `?page=2`.
- **Errors:** `400` validation `{"field": ["message"]}` or `{"non_field_errors": [...]}` · `401` not logged in · `403` not allowed · `404` not found *(also used when you are not allowed to know it exists)* · `405` method not allowed · `429` rate limited · `503` feature unavailable.
- **Money:** NPR, sent and returned as strings, e.g. `"1500.00"`.

## Earlier modules (unchanged behaviour)
Auth `/api/auth/*`, Categories `/api/categories/`, Properties `/api/properties/`, Favorites `/api/favorites/`, Services `/api/services/*`, Inquiries `/api/inquiries/`, Admin `/api/admin/users/` and `/api/admin/stats/`. See below and the README. Additions in earlier releases: properties accept `features` (list of tags); properties and providers now return `rating_avg` and `review_count`; `/api/admin/stats/` now includes reviews, documents, estimates, projects, conversations and payments.

## 0. Authentication additions  `/api/auth/`
| Method | URL | Notes |
|---|---|---|
| POST | `/api/auth/register/` | Sends a welcome email with a confirmation link (a mail failure never fails registration). Email is stored lower-case; duplicates are detected case-insensitively. |
| POST | `/api/auth/verify-email/` `{"token": "..."}` | Public. Marks the address confirmed; repeating is harmless; invalid/expired/foreign tokens → 400. Confirmation is **not required** to log in. |
| POST | `/api/auth/verify-email/resend/` | Logged in. 400 if already confirmed. Rate limited (`auth` scope). |
| GET/PATCH | `/api/auth/me/` | Adds `email_verified` (read-only) and `email_notifications` (writable opt-out). Security emails ignore the opt-out. |
| POST | `/api/auth/password/change/`, `/password/reset/confirm/` | Revoke all refresh tokens and email a security notice. |

Brute-force protection: `auth` throttle (default 20/min per client). The client is identified by the address the reverse proxy appended to `X-Forwarded-For` (`TRUSTED_PROXY_COUNT`), so a forged header cannot bypass the limit.

## 0b. Locations  `/api/locations/` (public, read-only, not paginated)
`GET /api/locations/districts/` → `[{"id", "name", "province"}]` (77 districts, A-Z). `GET /api/locations/municipalities/?district=Lalitpur` → `[{"id", "name", "district"}]` (case-insensitive; omit the parameter for all). The municipality list is **partial** (well-known urban municipalities); listing forms also accept free text. Managed with `manage.py seed_locations` and the Django admin site.

---
## 1. Reviews  `/api/reviews/`
| Method | URL | Auth | Purpose |
|---|---|---|---|
| GET | `/api/reviews/?property=1` or `?provider=2` | Public | List visible reviews (`rating`, `author`, `ordering=-created_at`) |
| POST | `/api/reviews/` | Logged in | Create a review |
| PATCH | `/api/reviews/{id}/` | Author | Edit `rating` / `comment` |
| DELETE | `/api/reviews/{id}/` | Author or admin | Delete |
| POST | `/api/reviews/{id}/hide/` `{"note": "..."}` / `/unhide/` | Admin | Moderate |

**Eligibility:** property reviews need a prior inquiry on that property; provider reviews need a *completed* service request with that provider. No reviewing your own listing/profile; one review per user per target.
```json
POST /api/reviews/   {"property": 12, "rating": 4, "comment": "Matched the photos."}
201 {"id": 5, "property": 12, "provider": null, "rating": 4, "comment": "...", "author": 3, "author_name": "ram", "is_hidden": false, ...}
400 {"non_field_errors": ["You can review a property only after sending an inquiry about it."]}
```

## 2. Notifications  `/api/notifications/` (logged in, own only)
`GET /` list (`?is_read=false&kind=`) · `GET /unread-count/` → `{"unread": 3}` · `GET /{id}/` · `POST /{id}/read/` · `POST /read-all/` → `{"marked_read": 5}` · `DELETE /{id}/`.
Kinds: `new_inquiry, inquiry_response, service_request, service_request_update, property_approved, property_rejected, new_review, account, payment, system`.
```json
{"id": 9, "kind": "new_inquiry", "title": "New inquiry on your property", "message": "...", "related_type": "inquiry", "related_id": 4, "is_read": false, "created_at": "..."}
```

## 3. Recommendations  `/api/recommendations/` (public; personalised when logged in)
`GET /properties/` and `GET /providers/`. Params — properties: `category, district, municipality, min_price, max_price, bedrooms, min_area, features=parking,garden, limit`; providers: `category, district, min_experience, limit`. `category`/`district` are hard filters; the rest affect score. Own listings and non-approved listings are never returned.
```json
200 {"disclaimer": "...not financial or investment advice...", "count": 1,
     "results": [{"score": 72.5, "reasons": ["Located in Lalitpur", "Within your price range"], "property": {...}}]}
```
Scoring weights live in `apps/recommendations/engine.py`; swap the engine via `PROPERTY_RECOMMENDER` / `PROVIDER_RECOMMENDER` settings.

## 4. Chatbot  `/api/chatbot/conversations/` (logged in, own only, 30 req/min, and a per-user daily cap `CHATBOT_DAILY_MESSAGE_LIMIT`, default 100 → `429`)
`POST /` new conversation · `GET /` list · `GET /{id}/` messages + disclaimer · `DELETE /{id}/` · `POST /{id}/messages/` `{"content": "Find a house in Pokhara"}`.
```json
201 {"user_message": {...}, "assistant_message": {"role": "assistant", "content": "...", "is_fallback": false, "ai_generated": true,
      "references": [{"type": "property", "id": 4, "title": "...", "district": "Pokhara", "price": "7000000.00"}]},
     "disclaimer": "This assistant gives general information only..."}
```
Messages understand simple hints such as `under 80 lakh` or `3 bedroom`. Only real approved listings/providers appear in `references` (each also carries `category`/`bedrooms` for properties). Listing text is treated as untrusted data in the prompt. Providers: `anthropic` or `openai` (any OpenAI-compatible API via `AI_BASE_URL`); repeated provider failures open a circuit breaker for `AI_BREAKER_COOLDOWN_SECONDS` and answers come from the fallback meanwhile. Each AI answer stores `ai_model` and token counts (visible to admins in `/api/admin/stats/` → `chatbot`). If the AI is not configured or fails, `is_fallback` is `true` and a safe canned answer is returned (never a 500).

## 5. Documents  `/api/documents/` (logged in; multipart upload)
| Method | URL | Purpose |
|---|---|---|
| GET/POST | `/api/documents/` | List visible / upload (`title, category, file`, optional `description, property`; admin only: `is_template=true`) |
| GET/PATCH/DELETE | `/api/documents/{id}/` | Metadata; owner/admin edit/delete |
| GET | `/api/documents/{id}/download/` | Download (owner, shared users, admin, or any logged-in user for templates) |
| POST | `/api/documents/{id}/share/` `{"email": "..."}` / `/unshare/` | Owner only |
| GET/POST/PATCH/DELETE | `/api/documents/categories/` | Read: logged in. Write: admin |

Allowed: PDF, DOCX, PNG, JPG up to 10 MB; content signature must match the extension. Responses never contain a file path — only `download_url` (an authenticated API route). Everything carries a "not legal advice" notice.

## 6. Cost estimation  `/api/estimates/`
`POST /` create + calculate · `GET /` your history · `GET /{id}/` · `DELETE /{id}/` · `GET /rates/` (logged in; sources and dates visible) · `POST/PATCH/DELETE /rates/` (admin).
```json
POST /api/estimates/ {"district": "Kathmandu", "building_type": "residential", "built_up_area_sqft": "1500", "floors": 2, "quality": "standard", "material_cost": "500000"}
201 {"total_cost": "1250000.00", "currency": "NPR", "breakdown": [{"category": "structure", "basis": "per_sqft_builtup", "quantity": "1500.00", "rate": "100.00", "amount": "150000.00", "source": "Dept. schedule 2026", "effective_date": "2026-01-01"}, ...],
     "warnings": ["No configured rate for 'Plumbing'; it is not included in the total."], "disclaimer": "This is an INDICATIVE estimate..."}
400 {"non_field_errors": ["No cost rates are configured for these inputs yet. ..."]}
```
**No prices ship with the system.** Admins create rates (`category, district, building_type, quality, basis, rate_npr, source, effective_date`). The most specific matching rate wins (district > building type > quality > default). Categories without a rate are reported, never guessed.

## 7. Construction projects  `/api/projects/`
| Method | URL | Who |
|---|---|---|
| GET/POST | `/api/projects/` | Logged in (creating copies all active stage templates) |
| GET | `/api/projects/{id}/` (stages, tasks, members), `/progress/` | Owner, members, admin |
| PATCH/DELETE | `/api/projects/{id}/` | Owner/admin |
| POST | `/api/projects/{id}/members/` `{"email": "...", "role": "viewer|editor"}`; DELETE `/members/{user_id}/` | Owner |
| PATCH | `/api/projects/stages/{id}/` (`status, description, estimated_days, start_date, expected_end_date`) | Owner/editor |
| POST | `/api/projects/stages/{id}/tasks/` `{"title": "..."}` | Owner/editor |
| PATCH/DELETE | `/api/projects/tasks/{id}/` (`is_done`, `title`) | Owner/editor |
| GET / POST,PATCH,DELETE | `/api/projects/templates/` | Logged in / admin (the configurable workflow) |

Load the default 18 stages with `python manage.py seed_project_stages`; admins can then edit, reorder, add or deactivate them.
```json
GET /api/projects/3/progress/ -> {"stages_total": 18, "stages_completed": 2, "stages_in_progress": 1, "tasks_total": 41, "tasks_completed": 7, "tasks_pending": 34, "percent_complete": 17.1}
```

## 8. Payments  `/api/payments/`  (eSewa, Khalti, built-in sandbox)
**The browser is never trusted.** A payment becomes `succeeded` only when the server itself has confirmed it with the gateway (eSewa status API / Khalti lookup) or received a correctly signed webhook (sandbox provider); the customer's redirect only triggers that check.

| Method | URL | Who |
|---|---|---|
| GET | `/api/payments/providers/` | Public. Enabled **and configured** methods: `[{"code": "esewa", "name": "eSewa", "mode": "sandbox"}]` |
| GET | `/api/payments/products/` | Public (admin manages: POST/PATCH/DELETE; deleting a product with payments → 409) |
| POST | `/api/payments/` `{"product": "featured-30d", "provider": "esewa", "related_type": "property", "related_id": 4}` | Logged in. **Price comes from the product, never the request.** |
| GET | `/api/payments/?status=&provider=&reference=` , `/api/payments/{id}/` | Own history (admin: all). Includes `transaction_id` once confirmed. |
| POST | `/api/payments/{id}/verify/` | Payer. Asks the gateway; **the request body is ignored**. Gateway unreachable → `502`, payment stays `pending`. |
| POST | `/api/payments/{id}/cancel/` | Payer, pending only. Asks the gateway first: if it was actually paid → `409` and the payment is settled instead of cancelled. |
| GET | `/api/payments/{id}/receipt/` | Owner/admin, **succeeded payments only** (otherwise 400). |
| GET | `/api/payments/callback/{provider}/{reference}/` | Public: where the gateway sends the customer. Verifies server-to-server, then `302` to `FRONTEND_URL/payments/result/{reference}`. Query-string values are never trusted. |
| POST | `/api/payments/webhook/sandbox/` | Built-in sandbox only; header `X-Signature` = HMAC-SHA256(raw body, `PAYMENT_WEBHOOK_SECRET`) |

**Create response (201):** `{"payment": {...}, "checkout_url": "...", "checkout": {"method": "POST"|"GET", "url": "https://...", "fields": {...}}}`. The client must redirect exactly as instructed: eSewa → auto-submitted signed form POST; Khalti → `GET` redirect to `payment_url`; sandbox → `checkout` is null (nothing to open).
**Duplicates:** an identical unfinished payment (same user, product, item) within `PAYMENT_PENDING_TTL_MINUTES` → `409` with the existing `payment`; an item already paid for → `409`. One gateway transaction id can settle only one payment (database constraint).
**eSewa (ePay v2):** form fields signed with HMAC-SHA256/base64 over `total_amount,transaction_uuid,product_code`; `transaction_uuid` is our payment reference; status confirmed via the status API (`COMPLETE` only if uuid, product code and amount match). **Khalti (KPG-2):** server-side `initiate` (amount in paisa, `Authorization: key <secret>`), result confirmed with `lookup` using the stored `pidx`; only `Completed` settles; `User canceled`/`Expired`/`Failed` fail the payment; every other state is held.
**Safety net:** `manage.py reconcile_payments` (cron, every 5 min) settles customers who paid but never came back, expires abandoned payments, and recovers money that arrived after a local cancel. `manage.py check_payment_gateways` probes connectivity/credentials without moving money.
Sandbox webhook body: `{"event_id": "...", "reference": "<payment.reference>", "status": "succeeded|failed", "amount": "1500.00", "currency": "NPR"}`. Bad signature → 400; replayed `event_id` → 200 "Duplicate event ignored"; amount mismatch → 400, payment stays pending. Local testing: `python manage.py simulate_sandbox_payment <reference>`.

## 9. Admin statistics  `GET /api/admin/stats/` (admin only)
Counts for users (by role), properties (by status), professionals (and unverified), inquiries, requests, reviews, documents, estimates, projects, conversations, payments (by status) and revenue, recent admin actions, and `chatbot`: `{provider, model, configured, breaker_open, ai_answers, fallback_answers, input_tokens, output_tokens}`.
