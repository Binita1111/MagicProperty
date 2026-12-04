# Magic Property API reference

Interactive docs (Swagger, generated from the code): `/api/docs/` , raw schema: `/api/schema/`.

## Conventions
- **Auth:** `Authorization: Bearer <access_token>` (get tokens from `POST /api/auth/login/`). "Public" = no token needed.
- **Pagination:** lists return `{"count", "next", "previous", "results"}`; use `?page=2`.
- **Errors:** `400` validation `{"field": ["message"]}` or `{"non_field_errors": [...]}` · `401` not logged in · `403` not allowed · `404` not found *(also used when you are not allowed to know it exists)* · `405` method not allowed · `429` rate limited · `503` feature unavailable.
- **Money:** NPR, sent and returned as strings, e.g. `"1500.00"`.

## Earlier modules (unchanged behaviour)
Auth `/api/auth/*`, Categories `/api/categories/`, Properties `/api/properties/`, Favorites `/api/favorites/`, Services `/api/services/*`, Inquiries `/api/inquiries/`, Admin `/api/admin/users/` and `/api/admin/stats/`. See README for the endpoint list. Additions in this release: properties accept `features` (list of tags); properties and providers now return `rating_avg` and `review_count`; `/api/admin/stats/` now includes reviews, documents, estimates, projects, conversations and payments.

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

## 4. Chatbot  `/api/chatbot/conversations/` (logged in, own only, 30 req/min)
`POST /` new conversation · `GET /` list · `GET /{id}/` messages + disclaimer · `DELETE /{id}/` · `POST /{id}/messages/` `{"content": "Find a house in Pokhara"}`.
```json
201 {"user_message": {...}, "assistant_message": {"role": "assistant", "content": "...", "is_fallback": false, "ai_generated": true,
      "references": [{"type": "property", "id": 4, "title": "...", "district": "Pokhara", "price": "7000000.00"}]},
     "disclaimer": "This assistant gives general information only..."}
```
Only real approved listings/providers appear in `references`. If the AI is not configured or fails, `is_fallback` is `true` and a safe canned answer is returned (never a 500).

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

## 8. Payments (sandbox)  `/api/payments/`
| Method | URL | Who |
|---|---|---|
| GET | `/api/payments/products/` | Public (admin manages: POST/PATCH/DELETE) |
| POST | `/api/payments/` `{"product": "featured-30d", "related_type": "property", "related_id": 4}` | Logged in. **Price comes from the product, never the request** |
| GET | `/api/payments/`, `/api/payments/{id}/` | Own history (admin: all) |
| POST | `/api/payments/{id}/verify/` | Payer. Re-checks with the provider; **the request body is ignored** |
| POST | `/api/payments/{id}/cancel/` | Payer, pending only |
| POST | `/api/payments/webhook/sandbox/` | Gateway only; header `X-Signature` = HMAC-SHA256(raw body, `PAYMENT_WEBHOOK_SECRET`) |

Webhook body: `{"event_id": "...", "reference": "<payment.reference>", "status": "succeeded|failed", "amount": "1500.00", "currency": "NPR"}`. Bad signature → 400; replayed `event_id` → 200 "Duplicate event ignored"; amount mismatch → 400, payment stays pending. Local testing: `python manage.py simulate_sandbox_payment <reference>`.
