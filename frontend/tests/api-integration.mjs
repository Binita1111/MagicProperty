/**
 * API integration tests: the REAL frontend client (src/lib/api.js) against a LIVE Django server.
 *
 *   npm run test:api            (needs the backend running; see README → Testing)
 *
 * Environment: API_URL (default http://127.0.0.1:8000/api), ADMIN_EMAIL / ADMIN_PASSWORD (an existing superuser).
 * The suite creates its own throw-away users/data (random suffix) — run it against a development or scratch database only.
 */
import * as api from "../src/lib/api.js";

// ---- a tiny test runner ------------------------------------------------------------------------------------------
const results = [];
let section = "";
const S = (name) => { section = name; console.log(`\n## ${name}`); };
async function T(name, fn) {
  try { await fn(); results.push({ section, name, ok: true }); console.log(`  PASS  ${name}`); }
  catch (e) { results.push({ section, name, ok: false, err: e.message }); console.log(`  FAIL  ${name}\n        ${String(e.message).split("\n")[0]}`); }
}
const ok = (c, msg) => { if (!c) throw new Error(msg || "assertion failed"); };
const eq = (a, b, msg) => { if (a !== b) throw new Error(`${msg || "not equal"}: got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`); };
/** The call must be rejected with this HTTP status. */
async function denied(p, status, msg) {
  try { await p; } catch (e) { if (status && e.status !== status) throw new Error(`${msg || "wrong status"}: got ${e.status} (${e.message}), expected ${status}`); return e; }
  throw new Error(`${msg || "expected the request to be rejected"} (status ${status}) but it succeeded`);
}

// ---- helpers -----------------------------------------------------------------------------------------------------
const RUN = Math.random().toString(36).slice(2, 8);
const PW = "Str0ng-Test-Pass!42";
const email = (r) => `${r}.${RUN}@e2e.test`;
const png = (name = "p.png") => new File([Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64")], name, { type: "image/png" });
const pdf = (name = "deed.pdf") => new File([Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n")], name, { type: "application/pdf" });
const exe = () => new File([Buffer.from("MZ\x90\x00 not a document")], "evil.pdf", { type: "application/pdf" });
const asUser = async (e, pw = PW) => { api.clearTokens(); await api.login(e, pw); return api.getMe(); };

// tokens live in window.localStorage in the browser; provide the same API in Node
const mem = new Map();
globalThis.window = { localStorage: { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) } };

const ADMIN = { email: process.env.ADMIN_EMAIL || "admin@e2e.test", password: process.env.ADMIN_PASSWORD || "Adm1n-Strong-Pass!7" };
const U = { buyer: email("buyer"), seller: email("seller"), pro: email("pro"), buyer2: email("buyer2") };
const ctx = {};

// ================================================================================================================
S("1. Authentication & registration");
await T("weak password is rejected with a field error", async () => {
  const e = await denied(api.register({ email: U.buyer, password: "12345678", role: "buyer" }), 400);
  ok(e.fieldErrors.password, "expected a password field error");
});
for (const [k, role] of [["buyer", "buyer"], ["seller", "seller"], ["pro", "provider"], ["buyer2", "buyer"]]) {
  await T(`register ${role}`, async () => { const u = await api.register({ email: U[k], password: PW, role, first_name: k }); eq(u.role, role); });
}
await T("duplicate email is rejected", async () => { await denied(api.register({ email: U.buyer, password: PW, role: "buyer" }), 400); });
await T("admin role cannot be self-assigned at registration", async () => {
  try { const u = await api.register({ email: email("sneaky"), password: PW, role: "admin" }); ok(u.role !== "admin", "registered as admin!"); }
  catch (e) { eq(e.status, 400); }
});
await T("wrong password → 401, no tokens saved", async () => { api.clearTokens(); await denied(api.login(U.buyer, "nope-nope-nope"), 401); ok(!api.hasSession()); });
await T("login stores a session and /auth/me/ returns the user", async () => { const me = await asUser(U.buyer); eq(me.email, U.buyer); ok(api.hasSession()); });
await T("protected endpoint without a token → 401", async () => { api.clearTokens(); await denied(api.listProjects(), 401); });
await T("logout invalidates the refresh token", async () => {
  await asUser(U.buyer); const refresh = mem.get("mp_refresh");
  await api.logout(); ok(!api.hasSession());
  const r = await fetch(`${api.API_URL}/auth/token/refresh/`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refresh }) });
  eq(r.status, 401, "blacklisted refresh token must not work");
});
await T("expired access token is refreshed transparently", async () => {
  await asUser(U.buyer); mem.set("mp_access", "garbage.token.value");
  const me = await api.getMe(); eq(me.email, U.buyer);
});
await T("password reset request never reveals whether the email exists", async () => {
  const a = await api.forgotPassword(U.buyer); const b = await api.forgotPassword("nobody@e2e.test");
  eq(JSON.stringify(a), JSON.stringify(b));
});

// ================================================================================================================
S("1b. Reference data (locations, categories)");
await T("districts are public and complete: 77 across 7 provinces", async () => {
  api.clearTokens(); const { districts } = await api.getLocations();
  eq(districts.length, 77); eq(new Set(districts.map((d) => d.province)).size, 7); eq(new Set(districts.map((d) => d.name)).size, 77, "distinct names");
  ok(districts.some((d) => d.name === "Taplejung" && d.province === "Koshi"), "far-east district present"); ok(!districts.some((d) => /\(/.test(d.name)), "districts, not cities like 'Pokhara (Kaski)'");
});
await T("municipality suggestions follow the district and are case-insensitive", async () => {
  const r = await fetch(`${api.API_URL}/locations/municipalities/?district=lalitpur`); const rows = await r.json();
  ok(rows.length >= 3 && rows.every((m) => m.district === "Lalitpur"), "Lalitpur rows only"); ok(rows.some((m) => m.name === "Godawari"));
});
await T("reference data cannot be changed by users", async () => {
  await asUser(ADMIN.email, ADMIN.password);
  const r = await fetch(`${api.API_URL}/locations/districts/`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${mem.get("mp_access")}` }, body: JSON.stringify({ name: "Hack", province: "X" }) });
  eq(r.status, 405, "read-only even for administrators (managed via seed commands / Django admin)");
});
await T("seeded document categories exist for the upload dropdown", async () => {
  await asUser(U.buyer); const cats = await api.getDocumentCategories(); ok(cats.some((c) => c.slug === "lalpurja") && cats.some((c) => c.kind === "contract_template"), "standard categories seeded");
});

// ================================================================================================================
S("2. Role-based access control");
await T("buyer cannot read admin stats / users", async () => {
  await asUser(U.buyer); await denied(api.getAdminStats(), 403); await denied(api.adminListUsers(), 403);
});
await T("buyer cannot approve a property or verify a provider", async () => { await denied(api.approveProperty(1), 403); await denied(api.verifyProvider(1, true), 403); });
await T("buyer cannot create categories, rates, templates or products", async () => {
  await denied(api.createCategory({ name: "X", slug: "x", kind: "property_type" }), 403);
  await denied(api.createRate({ category: "materials", rate_npr: 1, basis: "per_sqft_builtup", source: "x", effective_date: "2026-01-01" }), 403);
  await denied(api.createStageTemplate({ order: 99, name: "x" }), 403);
  await denied(api.createPaymentProduct({ code: "x", name: "x", purpose: "other", amount: 1 }), 403);
});
await T("buyer cannot create a property listing", async () => {
  const cats = await api.getCategories(); const t = cats.find((c) => c.kind === "property_type");
  const e = await denied(api.createProperty({ title: "Nope", category: t.id, price: 100, district: "Kathmandu", municipality: "KTM", description: "x".repeat(40) }));
  ok([400, 403].includes(e.status), `expected 400/403 got ${e.status}`);
});

// ================================================================================================================
S("3. Property lifecycle (seller → admin → public)");
let propId;
await T("property types load for the dropdown", async () => {
  const cats = await api.getCategories(); ok(cats.filter((c) => c.kind === "property_type").length >= 3, "no property types");
});
await T("seller creates a property with 2 photos → pending", async () => {
  await asUser(U.seller);
  const t = (await api.getCategories()).find((c) => c.name === "House");
  const { card, photoError } = await api.createProperty({ title: `E2E House ${RUN}`, category: String(t.id), price: "9500000", district: "Kathmandu", municipality: "Budhanilkantha", description: "A spacious family home close to the ring road. ".repeat(3), bedrooms: "3", bathrooms: "2", land_area: "4", area_unit: "aana", features: "parking, garden" }, [png("a.png"), png("b.png")]);
  eq(photoError, null, "photo upload"); eq(card.status, "pending"); propId = card.id;
  const raw = await api.getPropertyRaw(propId); eq(raw.images.length, 2, "both photos stored"); eq(raw.images.filter((i) => i.is_primary).length, 1, "exactly one primary photo");
});
await T("a non-image upload is rejected", async () => {
  const bad = new File([Buffer.from("not an image at all")], "x.png", { type: "image/png" });
  const r = await api.createProperty({ title: `Bad photo ${RUN}`, category: String((await api.getCategories()).find((c) => c.name === "House").id), price: "100", district: "Kathmandu", municipality: "K", description: "d".repeat(40) }, [bad]);
  ok(r.photoError, "server must refuse a fake image"); await api.deleteProperty(r.card.id);
});
await T("pending property is NOT public (anonymous + other buyer)", async () => {
  api.clearTokens(); eq((await api.getFeed({ type: "property", q: RUN })).results.length, 0, "anonymous sees pending");
  await denied(api.getPropertyRaw(propId), 404);
  await asUser(U.buyer); await denied(api.getPropertyRaw(propId), 404);
});
await T("admin sees it in the pending queue; rejecting needs a reason", async () => {
  await asUser(ADMIN.email, ADMIN.password); const q = await api.pendingProperties(); ok(q.some((p) => p.id === propId), "not in queue");
  await denied(api.rejectProperty(propId, ""), 400);
  await api.rejectProperty(propId, "Please add a clearer street address.");
  await asUser(U.seller); const mine = (await api.myProperties()).find((p) => p.id === propId); eq(mine.status, "rejected"); ok(mine.rejection_reason.includes("street"), "reason shown to owner");
});
await T("rejected property is still hidden from the public", async () => { api.clearTokens(); await denied(api.getPropertyRaw(propId), 404); });
await T("owner edits (removes 1 photo, adds 1) → back to pending", async () => {
  await asUser(U.seller); const raw = await api.getPropertyRaw(propId);
  const { card, photoError } = await api.updateProperty(propId, { title: `E2E House ${RUN} (updated)`, category: String(raw.category), price: "9800000", district: "Kathmandu", municipality: "Budhanilkantha", description: raw.description, features: "parking" }, [png("c.png")], [raw.images[0].id]);
  eq(photoError, null); eq(card.status, "pending"); eq((await api.getPropertyRaw(propId)).images.length, 2);
});
await T("another seller cannot edit or delete it", async () => {
  await asUser(U.pro); await denied(api.updateProperty(propId, { title: "hijack", category: "1", price: "1", district: "K", municipality: "K", description: "x".repeat(40) }, []));
  await denied(api.deleteProperty(propId));
});
await T("admin approves → appears publicly in feed and detail", async () => {
  await asUser(ADMIN.email, ADMIN.password); await api.approveProperty(propId);
  api.clearTokens(); const feed = await api.getFeed({ type: "property", q: RUN }); ok(feed.results.some((p) => p.id === propId), "not in public feed");
  ok((await api.getItem("property", propId)).title.includes("updated"));
});
await T("search, filter and sort work on the public feed", async () => {
  const hit = await api.getFeed({ type: "property", filters: { district: "Kathmandu", max_price: "10000000" } }); ok(hit.results.some((p) => p.id === propId), "district+price filter");
  const miss = await api.getFeed({ type: "property", filters: { district: "Kathmandu", max_price: "100" } }); ok(!miss.results.some((p) => p.id === propId), "price filter should exclude");
  const sorted = await api.getFeed({ type: "property", filters: { sort: "price_low" } }); ok(sorted.results.length >= 1);
});

// ================================================================================================================
S("4. Buyer ↔ seller interactions");
await T("buyer saves and un-saves a favorite", async () => {
  await asUser(U.buyer); await api.toggleFavorite({ id: propId }, true); ok((await api.getFavorites()).some((p) => p.id === propId));
  await api.toggleFavorite({ id: propId }, false); ok(!(await api.getFavorites()).some((p) => p.id === propId));
  await api.toggleFavorite({ id: propId }, true);
});
let inquiryId;
await T("buyer sends an inquiry; seller is notified and replies", async () => {
  await asUser(U.buyer); const i = await api.sendInquiry(propId, "Is this still available for viewing this week?", "9800000000"); inquiryId = i.id;
  await asUser(U.seller); ok((await api.getNotifications()).some((n) => n.related_type === "inquiry"), "seller not notified");
  ok((await api.getInquiries("received")).some((x) => x.id === inquiryId));
  await api.respondInquiry(inquiryId, "Yes — Saturday morning works."); await asUser(U.buyer);
  ok((await api.getNotifications()).some((n) => /respond/i.test(n.title)), "buyer not notified of reply");
});
await T("a stranger cannot read or answer someone else's inquiry", async () => {
  await asUser(U.buyer2); ok(!(await api.getInquiries("received")).some((x) => x.id === inquiryId)); await denied(api.respondInquiry(inquiryId, "hi"));
});
await T("buyer reviews the property once; rating validated", async () => {
  await asUser(U.buyer); await denied(api.sendReview({ property: propId }, 9, "bad"), 400);
  await api.sendReview({ property: propId }, 5, "Lovely place and responsive owner."); await denied(api.sendReview({ property: propId }, 4, "again"), 400);
});
await T("notifications can be marked read", async () => {
  await asUser(U.buyer); const before = await api.getUnreadCount(); const [n] = await api.getNotifications();
  await api.markNotificationRead(n.id); ok((await api.getUnreadCount()) <= before);
  await api.markAllNotificationsRead(); eq(await api.getUnreadCount(), 0);
});

// ================================================================================================================
S("5. Professional & service-request workflow");
let provId, listingId, reqId;
await T("professional creates a profile (unverified) and a service", async () => {
  await asUser(U.pro); const cat = (await api.getCategories()).find((c) => c.kind === "provider_type");
  const p = await api.createProfessional({ display_name: `E2E Builders ${RUN}`, experience_years: "8", bio: "Residential construction.", category: String(cat.id), district: "Lalitpur", municipality: "Lalitpur" });
  provId = p.id; eq(p.is_verified, false);
  const s = await api.createService({ title: `Home construction ${RUN}`, category: String(cat.id), description: "Full build service", price: "2500000" }); listingId = s.id;
});
await T("admin verifies the professional", async () => {
  await asUser(ADMIN.email, ADMIN.password); ok((await api.unverifiedProviders()).some((p) => p.id === provId));
  await api.verifyProvider(provId, true); ok((await api.getItem("professional", provId)).is_verified);
});
await T("buyer requests the service; professional accepts then completes", async () => {
  await asUser(U.buyer); const r = await api.sendServiceRequest(listingId, "Need a quote for a 2-storey house.", "Lalitpur"); reqId = r.id;
  await asUser(U.pro); await api.setRequestStatus(reqId, "accepted"); await api.setRequestStatus(reqId, "completed");
  await asUser(U.buyer); ok((await api.getServiceRequests()).find((x) => x.id === reqId).status === "completed");
});

// ================================================================================================================
S("6. Recommendations");
await T("property recommendations return scored results with reasons + disclaimer", async () => {
  await asUser(U.buyer2); const r = await api.getPropertyRecommendations({ district: "Kathmandu" });
  ok(r.disclaimer, "no disclaimer"); const x = r.results.find((y) => y.item.id === propId); ok(x, "seeded property not recommended"); ok(x.score > 0 && x.reasons.length > 0, "score/reasons missing");
});
await T("recommendations never include the viewer's own listing", async () => {
  await asUser(U.seller); ok(!(await api.getPropertyRecommendations({})).results.some((y) => y.item.id === propId));
});
await T("provider recommendations work for anonymous visitors", async () => {
  api.clearTokens(); const r = await api.getProviderRecommendations({ district: "Lalitpur" }); ok(r.results.some((y) => y.item.id === provId), "verified provider missing");
});

// ================================================================================================================
S("7. AI chatbot");
let convId;
await T("anonymous users cannot use the chatbot", async () => { api.clearTokens(); await denied(api.listConversations(), 401); });
await T("create conversation, send message, get a safe reply (fallback when no AI key)", async () => {
  await asUser(U.buyer); const c = await api.createConversation(); convId = c.id;
  const r = await api.sendChatMessage(convId, `Find a house in Kathmandu ${RUN}`);
  eq(r.user_message.role, "user"); eq(r.assistant_message.role, "assistant"); ok(r.disclaimer, "disclaimer");
  ok(typeof r.assistant_message.is_fallback === "boolean", "is_fallback flag present");
  ok(Array.isArray(r.assistant_message.references), "references array");
});
await T("references only point at real approved listings", async () => {
  const refs = (await api.getConversation(convId)).messages.flatMap((m) => m.references ?? []).filter((r) => r.type === "property");
  for (const r of refs) ok(await api.getItem("property", r.id), `reference #${r.id} is not a public property`);
});
await T("empty / oversized messages are rejected", async () => {
  await denied(api.sendChatMessage(convId, "   "), 400); await denied(api.sendChatMessage(convId, "x".repeat(5000)), 400);
});
await T("conversations are private to their owner", async () => {
  await asUser(U.buyer2); await denied(api.getConversation(convId), 404);
  await asUser(U.buyer); ok((await api.listConversations()).some((c) => c.id === convId)); await api.deleteConversation(convId); await denied(api.getConversation(convId), 404);
});

// ================================================================================================================
S("8. Documents");
let catId, docId, tplId;
await T("admin manages document categories (buyer cannot)", async () => {
  await asUser(U.buyer); await denied(api.createDocumentCategory({ name: "Nope", slug: "nope", kind: "other" }), 403);
  await asUser(ADMIN.email, ADMIN.password);
  const c = await api.createDocumentCategory({ name: `Land deeds ${RUN}`, slug: `land-deeds-${RUN}`, kind: "property_document", is_active: true }); catId = c.id;
  const u = await api.updateDocumentCategory(catId, { name: `Land deeds ${RUN} v2` }); ok(u.name.endsWith("v2"));
});
await T("seller uploads a PDF", async () => {
  await asUser(U.seller); const d = await api.uploadDocument({ title: `Title deed ${RUN}`, description: "scan", category: catId, file: pdf() }); docId = d.id; eq(d.is_owner, true);
});
await T("disguised executable is rejected (type checked by content)", async () => {
  const e = await denied(api.uploadDocument({ title: "evil", category: catId, file: exe() }), 400); ok(e.fieldErrors.file || e.message);
});
await T("unrelated user cannot see or download it", async () => {
  await asUser(U.buyer); ok(!(await api.listDocuments({})).some((d) => d.id === docId), "listed to a stranger");
  await denied(api.http?.(`/documents/${docId}/download/`) ?? fetch(`${api.API_URL}/documents/${docId}/download/`, { headers: { Authorization: `Bearer ${mem.get("mp_access")}` } }).then((r) => { if (!r.ok) { const e = new Error("denied"); e.status = r.status; throw e; } }), null);
});
await T("share by email → recipient lists and downloads the exact bytes", async () => {
  await asUser(U.seller); const r = await api.shareDocument(docId, U.buyer); eq(r.shared_with, 1);
  await asUser(U.buyer); ok((await api.listDocuments({})).some((d) => d.id === docId), "shared doc not listed");
  const res = await fetch(`${api.API_URL}/documents/${docId}/download/`, { headers: { Authorization: `Bearer ${mem.get("mp_access")}` } });
  eq(res.status, 200); ok((await res.text()).startsWith("%PDF-1.4"), "file content differs");
});
await T("unshare removes access", async () => {
  await asUser(U.seller); eq((await api.unshareDocument(docId, U.buyer)).shared_with, 0);
  await asUser(U.buyer); ok(!(await api.listDocuments({})).some((d) => d.id === docId));
});
await T("sharing with an unknown email fails cleanly", async () => { await asUser(U.seller); await denied(api.shareDocument(docId, "ghost@e2e.test"), 400); });
await T("only an admin can publish a template; all users can see it", async () => {
  await asUser(U.seller);
  // a non-admin must never end up with a published template: either refused outright, or stored as an ordinary private document
  try { const d = await api.uploadDocument({ title: `Seller template ${RUN}`, category: catId, file: pdf("t.pdf"), is_template: true }); eq(d.is_template, false, "non-admin published a template!"); }
  catch (e) { ok([400, 403].includes(e.status), `unexpected status ${e.status}`); }
  await asUser(ADMIN.email, ADMIN.password); const t = await api.uploadDocument({ title: `Sale agreement ${RUN}`, category: catId, file: pdf("tpl.pdf"), is_template: true }); tplId = t.id;
  await asUser(U.buyer2); ok((await api.listDocuments({ is_template: "true" })).some((x) => x.id === tplId));
});
await T("owner deletes their document; stranger cannot", async () => {
  await asUser(U.buyer2); await denied(api.deleteDocument(docId)); await asUser(U.seller); await api.deleteDocument(docId); ok(!(await api.listDocuments({})).some((d) => d.id === docId));
});

// ================================================================================================================
S("9. Cost estimation");
let estId, rateIds = [];
await T("estimate with no configured rates fails with a clear message", async () => {
  await asUser(U.buyer); const e = await denied(api.createEstimate({ district: "Kathmandu", building_type: "residential", built_up_area_sqft: 1000, floors: 2, quality: "standard" }), 400); ok(/rate/i.test(e.message), e.message);
});
await T("admin creates rates with source + effective date; validation enforced", async () => {
  await asUser(ADMIN.email, ADMIN.password);
  await denied(api.createRate({ category: "materials", rate_npr: -5, basis: "per_sqft_builtup", source: "x", effective_date: "2026-01-01" }), 400);
  for (const [category, rate] of [["materials", 1800], ["labor", 900], ["finishing", 700]]) {
    const r = await api.createRate({ category, rate_npr: rate, basis: "per_sqft_builtup", source: "E2E supplier list", effective_date: "2026-01-15", is_active: true }); rateIds.push(r.id);
  }
  const u = await api.updateRate(rateIds[0], { rate_npr: 1850 }); eq(Number(u.rate_npr), 1850);
});
await T("estimate is computed server-side with breakdown, sources and dates", async () => {
  await asUser(U.buyer); const e = await api.createEstimate({ title: "My home", district: "Kathmandu", building_type: "residential", built_up_area_sqft: 1000, floors: 2, quality: "standard" }); estId = e.id;
  eq(Number(e.total_cost), 1000 * (1850 + 900 + 700), "total"); const priced = e.breakdown.filter((l) => l.amount != null); eq(priced.length, 3, "three configured rates → three priced lines");
  ok(priced.every((l) => l.source && l.effective_date), "every priced line carries its source and effective date");
  ok(e.breakdown.filter((l) => l.amount == null).length >= 1 && e.warnings.length >= 1, "unpriced items are reported as warnings, not silently zero"); ok(e.disclaimer);
});
await T("user-supplied material/labor costs replace the rate lines", async () => {
  const e = await api.createEstimate({ district: "Kathmandu", building_type: "residential", built_up_area_sqft: 1000, floors: 1, quality: "standard", material_cost: 3000000, labor_cost: 1000000 });
  ok(Number(e.total_cost) >= 4000000, `total ${e.total_cost}`);
});
await T("invalid input is rejected (negative area, 0 floors)", async () => {
  await denied(api.createEstimate({ district: "Kathmandu", building_type: "residential", built_up_area_sqft: -5, floors: 1, quality: "standard" }), 400);
  await denied(api.createEstimate({ district: "Kathmandu", building_type: "residential", built_up_area_sqft: 100, floors: 0, quality: "standard" }), 400);
});
await T("history is private; delete works", async () => {
  await asUser(U.buyer2); ok(!(await api.listEstimates()).some((x) => x.id === estId)); await denied(api.deleteEstimate(estId), 404);
  await asUser(U.buyer); ok((await api.listEstimates()).some((x) => x.id === estId)); await api.deleteEstimate(estId); ok(!(await api.listEstimates()).some((x) => x.id === estId));
});

// ================================================================================================================
S("10. Construction projects");
let projId, stage1, taskId;
await T("create project → stages copied from templates", async () => {
  await asUser(U.seller); const p = await api.createProject({ title: `E2E Build ${RUN}`, district: "Kathmandu", start_date: "2026-03-01", expected_completion: "2026-12-01" }); projId = p.id;
  const d = await api.getProject(projId); ok(d.stages.length >= 10, `stages: ${d.stages.length}`); eq(d.my_access, "owner"); stage1 = d.stages[0];
});
await T("date validation: completion before start rejected", async () => { await denied(api.createProject({ title: "bad", start_date: "2026-05-01", expected_completion: "2026-01-01" }), 400); });
await T("add a task, complete it, progress updates from the server", async () => {
  const t = await api.addTask(stage1.id, "Obtain building permit"); taskId = t.id;
  await api.updateStage(stage1.id, { status: "in_progress" }); await api.updateTask(taskId, { is_done: true });
  const d = await api.getProject(projId); eq(d.progress.tasks_total >= 1, true); ok(d.progress.tasks_completed >= 1); ok(d.progress.percent_complete > 0); eq(d.status, "in_progress", "project status follows stages");
});
await T("owner adds editor + viewer; viewer is read-only, editor can update", async () => {
  await api.addProjectMember(projId, U.buyer, "viewer"); await api.addProjectMember(projId, U.pro, "editor");
  await asUser(U.buyer); eq((await api.getProject(projId)).my_access, "viewer"); await denied(api.updateTask(taskId, { is_done: false }), 403); await denied(api.addTask(stage1.id, "x"), 403);
  ok((await api.getNotifications()).some((n) => n.related_type === "project"), "member not notified");
  await asUser(U.pro); eq((await api.getProject(projId)).my_access, "editor"); await api.addTask(stage1.id, "Editor task");
  await denied(api.addProjectMember(projId, U.buyer2, "viewer"), 403, "editor must not manage members"); await denied(api.deleteProject(projId), 403);
});
await T("non-member cannot open the project", async () => { await asUser(U.buyer2); await denied(api.getProject(projId), 404); });
await T("owner removes a member; deletes project", async () => {
  await asUser(U.seller); const d = await api.getProject(projId); const m = d.members.find((x) => x.email === U.buyer);
  await api.removeProjectMember(projId, m.user); await asUser(U.buyer); await denied(api.getProject(projId), 404);
  await asUser(U.seller); await api.deleteProject(projId); await denied(api.getProject(projId), 404);
});
await T("admin manages stage templates", async () => {
  await asUser(ADMIN.email, ADMIN.password); const t = await api.createStageTemplate({ order: 99, name: `E2E stage ${RUN}`, default_checklist: ["a", "b"], estimated_days: 3, is_active: true });
  eq(t.default_checklist.length, 2); await api.updateStageTemplate(t.id, { name: "renamed" }); await denied(api.createStageTemplate({ order: 98, name: "bad", default_checklist: "nope" }), 400); await api.deleteStageTemplate(t.id);
});

// ================================================================================================================
S("11. Payments (sandbox)");
let prodCode = `e2e-feature-${RUN}`, payId;
await T("admin creates a product; buyers cannot", async () => {
  await asUser(U.buyer); await denied(api.createPaymentProduct({ code: "hack", name: "hack", purpose: "other", amount: 1 }), 403);
  await asUser(ADMIN.email, ADMIN.password); const p = await api.createPaymentProduct({ code: prodCode, name: "Featured listing", description: "Highlight a property", purpose: "featured_property", amount: "1500.00", is_active: true }); eq(p.code, prodCode);
  await denied(api.createPaymentProduct({ code: "zero", name: "zero", purpose: "other", amount: "0" }), 400);
});
await T("products are visible to everyone, active only", async () => { api.clearTokens(); ok((await api.listPaymentProducts()).some((p) => p.code === prodCode)); });
await T("price comes from the server — a client-sent amount is ignored", async () => {
  await asUser(U.seller);
  const res = await fetch(`${api.API_URL}/payments/`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${mem.get("mp_access")}` }, body: JSON.stringify({ product: prodCode, amount: "1", related_type: "property", related_id: propId }) });
  eq(res.status, 201); const b = await res.json(); eq(Number(b.payment.amount), 1500, "amount must be the product's price"); payId = b.payment.id; eq(b.payment.status, "pending");
});
await T("cannot pay for someone else's property", async () => { await asUser(U.buyer); await denied(api.createPayment(prodCode, { related_type: "property", related_id: propId }), 400); });
await T("verify with no provider confirmation stays pending (browser cannot mark success)", async () => {
  await asUser(U.seller); const v = await api.verifyPayment(payId); eq(v.status, "pending");
});
await T("an unsigned/forged webhook cannot complete a payment", async () => {
  const r = await fetch(`${api.API_URL}/payments/webhook/sandbox/`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reference: "x", status: "succeeded" }) });
  ok([400, 401, 403, 404].includes(r.status), `webhook status ${r.status}`); await asUser(U.seller); eq((await api.verifyPayment(payId)).status, "pending");
});
await T("payment history is private; pending payment can be cancelled once", async () => {
  await asUser(U.buyer2); ok(!(await api.listPayments()).some((p) => p.id === payId)); await denied(api.verifyPayment(payId), 404);
  await asUser(U.seller); ok((await api.listPayments()).some((p) => p.id === payId)); eq((await api.cancelPayment(payId)).status, "cancelled"); await denied(api.cancelPayment(payId), 400);
});
await T("admin sees all payments", async () => { await asUser(ADMIN.email, ADMIN.password); ok((await api.listPayments()).some((p) => p.id === payId)); });

// ================================================================================================================
S("12. Admin dashboard");
await T("platform statistics reflect real data", async () => {
  await asUser(ADMIN.email, ADMIN.password); const s = await api.getAdminStats(); ok(s.users >= 5); ok(s.properties.approved >= 1); ok(s.providers >= 1); ok("revenue_npr" in s);
});
await T("user management: list, filter, search, change role, deactivate (locks login), reactivate", async () => {
  const list = await api.adminListUsers({ search: RUN }); ok(list.count >= 4); const u = list.results.find((x) => x.email === U.buyer2);
  await api.adminUpdateUser(u.id, { is_active: false }); await denied((async () => { api.clearTokens(); await api.login(U.buyer2, PW); })(), 401);
  await asUser(ADMIN.email, ADMIN.password); await api.adminUpdateUser(u.id, { is_active: true, role: "seller" }); eq((await asUser(U.buyer2)).role, "seller");
  await asUser(ADMIN.email, ADMIN.password); await api.adminUpdateUser(u.id, { role: "buyer" });
});
await T("review moderation: hide needs a note, hidden review leaves public view, restore", async () => {
  const revs = await api.adminListReviews({}); const r = revs.results.find((x) => x.property === propId); ok(r, "review not listed for admin");
  await api.hideReview(r.id, "Contains personal data"); api.clearTokens(); ok(!(await api.getReviews({ property: propId })).some((x) => x.id === r.id), "hidden review still public");
  await asUser(ADMIN.email, ADMIN.password); await api.unhideReview(r.id); api.clearTokens(); ok((await api.getReviews({ property: propId })).some((x) => x.id === r.id));
});
await T("category management: create → shows in public dropdown → update → delete", async () => {
  await asUser(ADMIN.email, ADMIN.password); const c = await api.createCategory({ name: `Villa ${RUN}`, slug: `property-type-villa-${RUN}`, kind: "property_type", is_active: true });
  ok((await api.getCategories()).some((x) => x.id === c.id), "new type missing from dropdown source");
  await api.updateCategory(c.id, { is_active: false }); ok(!(await api.getCategories()).some((x) => x.id === c.id), "inactive type must disappear");
  await api.deleteCategory(c.id);
});
await T("rates and products can be deleted", async () => { for (const id of rateIds) await api.deleteRate(id); await asUser(ADMIN.email, ADMIN.password); const p = (await api.adminListPaymentProducts()).find((x) => x.code === prodCode); await api.deletePaymentProduct(p.id).catch((e) => ok([400, 409].includes(e.status), "unexpected: " + e.message)); });

// ================================================================================================================
S("13. Owner removes listing");
await T("owner 'delete' deactivates and hides the property", async () => {
  await asUser(U.seller); await api.deleteProperty(propId); api.clearTokens(); ok(!(await api.getFeed({ type: "property", q: RUN })).results.some((p) => p.id === propId));
});

// ================================================================================================================
S("14. Email confirmation, payment methods, chatbot status");
await T("payment methods are public and list only what is configured", async () => {
  api.clearTokens(); const m = await api.listPaymentProviders(); ok(Array.isArray(m) && m.length >= 1 && m.every((x) => x.code && x.name && x.mode), "shape"); ok(!JSON.stringify(m).match(/secret|key/i), "no credentials in the response");
});
await T("email confirmation: new accounts start unconfirmed, bad tokens are refused, opt-out persists", async () => {
  await denied(api.verifyEmail("not-a-token"), 400);
  const me = await asUser(U.buyer2); eq(me.email_verified, false); eq(me.email_notifications, true);
  await api.updateMe({ email_notifications: false }); eq((await api.getMe()).email_notifications, false); await api.updateMe({ email_notifications: true });
  eq((await api.resendVerification()).detail.includes("sent"), true);
});
await T("a payment can be looked up by its reference and has a receipt only when paid", async () => {
  await asUser(U.seller); const p = (await api.listPayments())[0]; ok(p, "seller has a payment from earlier"); eq((await api.getPaymentByReference(p.reference)).id, p.id);
  await denied(api.getReceipt(p.id), 400, "no receipt for an unpaid payment");
});
await T("admin statistics include AI usage and report that AI is not configured", async () => {
  await asUser(ADMIN.email, ADMIN.password); const s = await api.getAdminStats(); eq(s.chatbot.configured, false); ok("ai_answers" in s.chatbot && "input_tokens" in s.chatbot);
});

// ================================================================================================================
const failed = results.filter((r) => !r.ok);
console.log(`\n==== ${results.length - failed.length}/${results.length} passed ====`);
failed.forEach((f) => console.log(`FAILED [${f.section}] ${f.name}\n   → ${f.err}`));
process.exit(failed.length ? 1 : 0);
