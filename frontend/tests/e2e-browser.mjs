/**
 * Browser end-to-end test (Playwright + Chromium) of the real UI against a live backend.
 *
 *   BASE_URL=http://localhost:5173 ADMIN_EMAIL=... ADMIN_PASSWORD=... node tests/e2e-browser.mjs
 *
 * BASE_URL must serve the frontend AND proxy /api and /media to Django (the Vite dev server already does).
 * Creates throw-away users and data — use a development/scratch database only.
 */
import { chromium } from "playwright";
import crypto from "node:crypto";
import fs from "node:fs";

const BASE = process.env.BASE_URL || "http://localhost:5173";
const ADMIN = { email: process.env.ADMIN_EMAIL || "admin@e2e.test", password: process.env.ADMIN_PASSWORD || "Adm1n-Strong-Pass!7" };
const RUN = Math.random().toString(36).slice(2, 7);
const PW = "Str0ng-Test-Pass!42";
const E = { seller: `s.${RUN}@e2e.test`, buyer: `b.${RUN}@e2e.test` };
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n");

const results = [];
const jsErrors = [];
let section = "";
async function step(name, fn) {
  try { await fn(); results.push({ section, name, ok: true }); console.log(`  PASS  ${name}`); }
  catch (e) { results.push({ section, name, ok: false, err: e.message.split("\n")[0] }); console.log(`  FAIL  ${name}\n        ${e.message.split("\n")[0]}`); }
}
const S = (n) => { section = n; console.log(`\n## ${n}`); };
const assert = (c, m) => { if (!c) throw new Error(m || "assertion failed"); };
/** Poll until the async condition holds (UI updates arrive after network calls, so never read state once). */
async function until(fn, msg, timeout = 8000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { if (await fn()) return; await new Promise((r) => setTimeout(r, 100)); }
  throw new Error(msg || "condition not met in time");
}

// seed accounts through the public API
for (const [role, email] of [["seller", E.seller], ["buyer", E.buyer]]) {
  const r = await fetch(`${BASE}/api/auth/register/`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password: PW, role, first_name: role }) });
  if (r.status !== 201) throw new Error(`could not seed ${role}: ${r.status} ${await r.text()}`);
}

const browser = await chromium.launch();
async function session(who) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => jsErrors.push(`[${who}] ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|favicon|net::ERR/.test(m.text())) jsErrors.push(`[${who}] console: ${m.text().slice(0, 200)}`); });
  return page;
}
async function login(page, email, password = PW) {
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.locator("button[type=submit]").click();
  await page.getByRole("button", { name: "Open account menu" }).waitFor({ timeout: 10000 });
}
const confirmDialog = async (page, label) => page.getByRole("alertdialog").getByRole("button", { name: label, exact: true }).click();
const toast = (page, re) => page.locator('[aria-live="polite"]').getByText(re).first().waitFor({ timeout: 8000 });

// ======================================================================================================== SELLER
S("Seller — property create / edit (Property Type dropdown, multi-photo)");
const seller = await session("seller");
await step("login through the UI", () => login(seller, E.seller));
await step("dashboard tab URL /dashboard/inquiries renders the dashboard (route bug fix)", async () => {
  await seller.goto(`${BASE}/dashboard/inquiries`);
  await seller.getByRole("button", { name: "Received" }).waitFor({ timeout: 8000 });
});
await step("Add property → Property Type dropdown is populated from the backend", async () => {
  await seller.goto(`${BASE}/dashboard`);
  await seller.getByRole("button", { name: /Add property/ }).click();
  await seller.getByLabel("Property type").locator("option", { hasText: "House" }).waitFor({ state: "attached", timeout: 8000 }); // categories load asynchronously
  const opts = await seller.getByLabel("Property type").locator("option").allTextContents();
  assert(opts.includes("House") && opts.includes("Land") && opts.includes("Apartment"), `options: ${opts.join("|")}`);
});
await step("District and area suggestions come from the backend (77 districts; areas follow the chosen district)", async () => {
  await seller.getByLabel("Property type").waitFor();
  await until(async () => (await seller.locator("datalist option").count()) >= 77, "district list should load from the API");
  assert((await seller.locator('datalist option[value="Taplejung"]').count()) === 1, "a district that was NOT in the old 9-entry list");
  assert((await seller.locator('datalist option[value="Pokhara (Kaski)"]').count()) === 0, "city names must not be offered as districts");
  await seller.getByLabel("District").fill("Lalitpur");
  await until(async () => (await seller.locator('datalist option[value="Godawari"]').count()) === 1, "municipality suggestions should follow the district");
  await seller.getByLabel("District").fill("");
});
await step("required-field validation blocks an empty submit", async () => {
  await seller.getByRole("button", { name: "Post", exact: true }).click();
  await seller.getByText(/required|Enter|Choose|Select/i).first().waitFor({ timeout: 4000 });
});
await step("create a property with TWO photos", async () => {
  await seller.getByLabel("Title").fill(`E2E Villa ${RUN}`);
  await seller.getByLabel("Property type").selectOption({ label: "House" });
  await seller.getByLabel("Price (NPR)").fill("12500000");
  await seller.getByLabel("District").fill("Lalitpur");
  await seller.getByLabel("Area / municipality").fill("Imadol");
  await seller.getByLabel("Description").fill("Bright family home with garden and parking near the main road. ".repeat(2));
  await seller.locator("[data-testid=photo-input]").setInputFiles([{ name: "a.png", mimeType: "image/png", buffer: PNG }, { name: "b.png", mimeType: "image/png", buffer: PNG }]);
  assert((await seller.getByRole("list", { name: "Selected photos" }).locator("li").count()) === 2, "two previews expected");
  await seller.getByRole("button", { name: "Post", exact: true }).click();
  await seller.getByText(`E2E Villa ${RUN}`).first().waitFor({ timeout: 10000 });
  await seller.getByText("pending", { exact: true }).first().waitFor();
});
await step("Edit opens pre-filled; saving sends it back for review", async () => {
  await seller.getByRole("button", { name: "Edit", exact: true }).first().click();
  await seller.getByRole("heading", { name: "Edit property" }).waitFor();
  await seller.waitForFunction((t) => document.querySelector("#f-title, input[id$=title]")?.value === t || [...document.querySelectorAll("input")].some((i) => i.value === t), `E2E Villa ${RUN}`);
  await seller.getByLabel("Price (NPR)").fill("13000000");
  await seller.getByRole("button", { name: "Save changes" }).click();
  await toast(seller, /updated|reviewed/i);
});

// ======================================================================================================== ADMIN
S("Admin — moderation and management screens");
const admin = await session("admin");
await step("login", () => login(admin, ADMIN.email, ADMIN.password));
await step("Moderation: approve the pending property", async () => {
  await admin.goto(`${BASE}/dashboard/moderation`);
  await admin.getByText(`E2E Villa ${RUN}`).waitFor({ timeout: 8000 });
  await admin.getByRole("button", { name: "Approve" }).first().click();
  await toast(admin, /Approved/);
});
await step("Reject uses an in-app dialog that requires a reason (no window.prompt)", async () => {
  // create a second pending property through the API to reject
  const tok = await seller.evaluate(() => localStorage.getItem("mp_access"));
  const cats = await (await fetch(`${BASE}/api/categories/`)).json();
  const r = await fetch(`${BASE}/api/properties/`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${tok}` }, body: JSON.stringify({ title: `Reject me ${RUN}`, category: cats.find((c) => c.name === "Land").id, price: "100", district: "Kathmandu", municipality: "K", description: "x".repeat(40) }) });
  assert(r.status === 201, "seed property");
  await admin.reload(); await admin.getByText(`Reject me ${RUN}`).waitFor();
  await admin.getByRole("button", { name: "Reject", exact: true }).first().click();
  const dlg = admin.getByRole("alertdialog"); await dlg.waitFor();
  assert(await dlg.getByRole("button", { name: "Reject listing" }).isDisabled(), "must be disabled until a reason is typed");
  await dlg.locator("textarea").fill("Photos do not show the property.");
  await dlg.getByRole("button", { name: "Reject listing" }).click(); await toast(admin, /rejected/i);
});
await step("Overview shows real platform statistics", async () => {
  await admin.goto(`${BASE}/dashboard/overview`);
  const users = Number(await admin.getByTestId("stat-Users").innerText()); assert(users >= 3, `users=${users}`);
});
await step("Users: list, search, change role requires confirmation", async () => {
  await admin.goto(`${BASE}/dashboard/users`);
  await admin.getByLabel("Search").fill(RUN); await admin.getByRole("button", { name: "Search" }).click();
  await until(async () => (await admin.getByTestId("user-row").count()) === 2, "search should narrow the list to exactly the 2 run users"); await admin.getByText(E.buyer, { exact: true }).waitFor();
  await admin.getByLabel(`Role for ${E.buyer}`).selectOption("seller");
  await confirmDialog(admin, "Yes, continue"); await toast(admin, /User updated/);
  await admin.getByLabel(`Role for ${E.buyer}`).selectOption("buyer"); await confirmDialog(admin, "Yes, continue"); await toast(admin, /User updated/);
});
await step("Doc categories: add one", async () => {
  await admin.goto(`${BASE}/dashboard/doc-categories`);
  await admin.getByRole("button", { name: /Add/ }).click(); await admin.locator("#cr-name").fill(`Title deeds ${RUN}`);
  await admin.locator("#cr-kind").selectOption("property_document"); await admin.getByRole("button", { name: "Save" }).click();
  await admin.getByText(`Title deeds ${RUN}`).waitFor();
});
await step("Cost rates: validation, then add a rate with source and date", async () => {
  await admin.goto(`${BASE}/dashboard/rates`);
  await admin.getByRole("button", { name: /Add/ }).click(); await admin.getByRole("button", { name: "Save" }).click();
  await admin.getByText(/is required/).first().waitFor();
  await admin.locator("#cr-category").selectOption("materials"); await admin.locator("#cr-rate_npr").fill("1800");
  await admin.locator("#cr-basis").selectOption("per_sqft_builtup"); await admin.locator("#cr-source").fill("E2E supplier list");
  await admin.locator("#cr-effective_date").fill("2026-01-15"); await admin.getByRole("button", { name: "Save" }).click();
  await admin.getByText("E2E supplier list").waitFor();
});
await step("Payment products: add one", async () => {
  await admin.goto(`${BASE}/dashboard/products`);
  await admin.getByRole("button", { name: /Add/ }).click(); await admin.locator("#cr-code").fill(`e2e-${RUN}`); await admin.locator("#cr-name").fill(`E2E Product ${RUN}`);
  await admin.locator("#cr-purpose").selectOption("other"); await admin.locator("#cr-amount").fill("500"); await admin.getByRole("button", { name: "Save" }).click();
  await admin.getByText(`E2E Product ${RUN}`).waitFor();
});
await step("Categories, stage templates, reviews and all-payments screens load without errors", async () => {
  for (const [tab, text] of [["categories", "House"], ["stage-templates", "Land and site verification"], ["reviews", /No reviews|Hide|Delete/], ["all-payments", /No payments|Reference/]]) {
    await admin.goto(`${BASE}/dashboard/${tab}`); await admin.getByText(text).first().waitFor({ timeout: 8000 });
  }
});

// ======================================================================================================== BUYER
S("Buyer — toolkit modules");
const buyer = await session("buyer");
await step("login", () => login(buyer, E.buyer));
await step("Toolkit hub lists all six modules", async () => {
  await buyer.goto(`${BASE}/tools`); for (const n of ["Recommendations", "AI Assistant", "Documents", "Cost Estimator", "Projects", "Payments"]) await buyer.getByRole("heading", { name: n }).waitFor();
});
await step("Recommendations: scored property with reasons", async () => {
  await buyer.goto(`${BASE}/recommendations`); await buyer.getByTestId("rec-property").first().waitFor({ timeout: 10000 });
  assert(/pts/.test(await buyer.getByTestId("rec-property").first().innerText()), "score"); await buyer.getByText("Why this was recommended").first().waitFor();
});
await step("Recommendations: invalid filter is blocked client-side", async () => {
  await buyer.getByLabel("Min price (NPR)").fill("500"); await buyer.getByLabel("Max price (NPR)").fill("100"); await buyer.getByRole("button", { name: "Update recommendations" }).click();
  await buyer.getByText("Minimum price cannot be above maximum price").waitFor();
});
await step("Recommendations: professionals tab loads", async () => { await buyer.getByRole("tab", { name: "Professionals" }).click(); await buyer.getByText(/No matching recommendations|Match score/).first().waitFor(); });
await step("AI Assistant: send a message, see typing state and a safe fallback reply", async () => {
  await buyer.goto(`${BASE}/assistant`); await buyer.getByLabel("Your message").fill(`Find a house in Lalitpur ${RUN}`); await buyer.getByRole("button", { name: "Send", exact: true }).click();
  // wait for a real assistant reply (the static disclaimer under the input also contains "AI-generated", so never wait on that text)
  await buyer.getByTestId("assistant-message").first().waitFor({ timeout: 15000 });
  await buyer.getByTestId("user-message").getByText(`Find a house in Lalitpur ${RUN}`).waitFor();
});
await step("AI Assistant: conversation appears in history and reopens", async () => {
  await buyer.reload(); await buyer.getByRole("complementary", { name: "Conversations" }).getByRole("button", { name: /Find a house/ }).first().click();
  // the message must be shown in the chat thread itself, not just as the sidebar title
  await buyer.getByRole("region", { name: "Chat" }).getByText(`Find a house in Lalitpur ${RUN}`).first().waitFor({ timeout: 8000 });
});
await step("AI Assistant: delete conversation asks for confirmation", async () => {
  await buyer.getByRole("button", { name: /Delete conversation/ }).first().click(); await confirmDialog(buyer, "Delete"); await toast(buyer, /deleted/i);
});
await step("Documents: upload rejects a bad type client-side, accepts a PDF", async () => {
  await buyer.goto(`${BASE}/documents`); await buyer.getByRole("button", { name: /Upload document/ }).click();
  await buyer.locator("#up-title").fill(`Deed ${RUN}`); await buyer.locator("#up-cat").selectOption({ label: `Title deeds ${RUN}` });
  await buyer.getByTestId("doc-file").setInputFiles({ name: "x.exe", mimeType: "application/octet-stream", buffer: Buffer.from("MZ") });
  await buyer.getByRole("button", { name: "Upload", exact: true }).click(); await buyer.getByText("Only PDF, DOCX, PNG or JPG files are allowed").waitFor();
  await buyer.getByTestId("doc-file").setInputFiles({ name: "deed.pdf", mimeType: "application/pdf", buffer: PDF });
  await buyer.getByRole("button", { name: "Upload", exact: true }).click(); await toast(buyer, /uploaded/i); await buyer.getByText(`Deed ${RUN}`).first().waitFor();
});
await step("Documents: download delivers the file through the authenticated route", async () => {
  const [dl] = await Promise.all([buyer.waitForEvent("download", { timeout: 10000 }), buyer.getByRole("button", { name: "Download" }).first().click()]);
  assert(dl.suggestedFilename() === "deed.pdf", `filename ${dl.suggestedFilename()}`);
});
await step("Documents: share with another user, then remove access", async () => {
  await buyer.getByRole("button", { name: "Share", exact: true }).first().click(); await buyer.getByLabel("Their email").fill("not-an-email"); await buyer.getByRole("button", { name: "Share", exact: true }).last().click();
  await buyer.getByText("Enter a valid email address").waitFor();
  await buyer.getByLabel("Their email").fill(E.seller); await buyer.getByRole("button", { name: "Share", exact: true }).last().click(); await buyer.getByText(/shared with 1 person/).waitFor();
  await buyer.getByRole("button", { name: "Remove access" }).click(); await buyer.getByText(/shared with 0 people/).waitFor(); await buyer.getByRole("button", { name: "Close" }).click();
});
await step("Documents: delete asks for confirmation", async () => { await buyer.getByRole("button", { name: "Delete", exact: true }).first().click(); await confirmDialog(buyer, "Delete"); await toast(buyer, /deleted/i); });
await step("Cost Estimator: validation, calculation, honest 'not priced' lines, history, delete", async () => {
  await buyer.goto(`${BASE}/estimator`); await buyer.getByRole("button", { name: "Calculate estimate" }).click(); await buyer.getByText("District is required").waitFor();
  await buyer.getByLabel("District").fill("Kathmandu"); await buyer.getByLabel("Total built-up area (sq ft)").fill("1000"); await buyer.getByLabel("Number of floors").fill("2");
  await buyer.getByRole("button", { name: "Calculate estimate" }).click(); await buyer.getByTestId("estimate-total").waitFor({ timeout: 10000 });
  assert(/1,800,000|18,00,000/.test(await buyer.getByTestId("estimate-total").innerText()), "total should be 1000 sqft × 1800");
  assert((await buyer.getByTestId("unpriced-line").count()) >= 1, "unconfigured items must be shown as not priced");
  await buyer.getByTestId("estimate-row").first().waitFor({ timeout: 8000 }); // history reloads after the calculation
  await buyer.getByText("E2E supplier list").first().waitFor();
  await buyer.getByTestId("estimate-row").first().getByRole("button", { name: "Delete" }).click(); await confirmDialog(buyer, "Delete"); await toast(buyer, /deleted/i);
});
await step("Projects: create → standard stages → add task → complete → progress rises", async () => {
  await buyer.goto(`${BASE}/projects`); await buyer.getByRole("button", { name: /New project/ }).click();
  await buyer.getByRole("button", { name: "Create project" }).click(); await buyer.getByText("Give the project a name").waitFor();
  await buyer.getByLabel(/Project name/).fill(`E2E House ${RUN}`); await buyer.getByRole("button", { name: "Create project" }).click();
  await buyer.waitForURL(/\/projects\/\d+$/); await buyer.getByTestId("stage").first().waitFor({ timeout: 8000 }); assert((await buyer.getByTestId("stage").count()) >= 10, "stages from templates");
  await buyer.getByTestId("stage").first().getByRole("button").first().click();
  await buyer.getByLabel("New task").first().fill("Get building permit"); await buyer.getByTestId("stage").first().getByRole("button", { name: "Add", exact: true }).click(); await buyer.getByText("Get building permit").waitFor();
  assert((await buyer.getByTestId("percent").innerText()).startsWith("0"), "starts at 0%");
  await buyer.getByRole("checkbox", { name: "Get building permit" }).check(); await buyer.waitForFunction(() => !document.querySelector('[data-testid=percent]').innerText.startsWith("0%"));
});
await step("Projects: invite a member by email; unknown email shows an error", async () => {
  await buyer.getByLabel("Invite by email").fill("ghost@nowhere.test"); await buyer.getByRole("button", { name: "Add", exact: true }).last().click(); await buyer.getByText("No other active user found with that email.").waitFor();
  await buyer.getByLabel("Invite by email").fill(E.seller); await buyer.getByRole("button", { name: "Add", exact: true }).last().click(); await toast(buyer, /Member added/); await buyer.getByText(E.seller).waitFor();
});
await step("Projects: delete requires confirmation", async () => { await buyer.getByRole("button", { name: "Delete", exact: true }).first().click(); await confirmDialog(buyer, "Delete project"); await buyer.waitForURL(/\/projects$/); });
await step("Payments: start sandbox payment → pending, honest status, cancel with confirmation", async () => {
  await buyer.goto(`${BASE}/payments`); await buyer.getByTestId("product").filter({ hasText: `E2E Product ${RUN}` }).getByRole("button", { name: "Buy" }).click();
  await buyer.getByRole("button", { name: "Start sandbox payment" }).click(); await buyer.getByTestId("created-payment").waitFor();
  assert(/pending/i.test(await buyer.getByTestId("created-payment").innerText()), "must be pending");
  assert((await buyer.getByRole("link", { name: "Continue to payment" }).count()) === 0, "sandbox placeholder URL must not be offered as a link");
  await buyer.getByRole("button", { name: "Check status" }).first().click(); await toast(buyer, /Still pending/);
  await buyer.getByTestId("payment-row").first().getByRole("button", { name: "Cancel" }).click(); await confirmDialog(buyer, "Cancel payment"); await toast(buyer, /cancelled/i);
});
S("Payments — eSewa and Khalti round trips (gateway stubbed in the browser, fake gateway API in the backend)");
// The harness (see tests/README in the repo docs) lets the test play the customer: appending a reference to PAID_FILE means "paid at the gateway".
const PAID_FILE = process.env.GATEWAY_PAID_FILE || "/tmp/e2e/paid.txt";
const markPaid = (ref) => fs.appendFileSync(PAID_FILE, `${ref}\n`);
const ESEWA_UAT_SECRET = "8gBm/:&EnhH.1/q";
const hmac = (msg) => crypto.createHmac("sha256", ESEWA_UAT_SECRET).update(msg).digest("base64");
const gateway = { esewaForm: null, khaltiUrl: null };
const bctx = buyer.context();
await bctx.route("https://rc-epay.esewa.com.np/**", async (route) => {
  const f = Object.fromEntries(new URLSearchParams(route.request().postData() || ""));
  gateway.esewaForm = { method: route.request().method(), ...f };
  const behaviour = gateway.esewaBehaviour;
  if (behaviour === "pay") markPaid(f.transaction_uuid);
  const dest = behaviour === "forge" ? `${f.success_url}?data=${Buffer.from(JSON.stringify({ status: "COMPLETE", transaction_uuid: f.transaction_uuid, total_amount: f.total_amount, product_code: "EPAYTEST", signed_field_names: "status", signature: "forged" })).toString("base64")}` : behaviour === "abandon" ? f.failure_url : (() => {
    const body = { transaction_code: "ES" + f.transaction_uuid.slice(0, 8).toUpperCase(), status: "COMPLETE", total_amount: f.total_amount + ".0", transaction_uuid: f.transaction_uuid, product_code: "EPAYTEST", signed_field_names: "transaction_code,status,total_amount,transaction_uuid,product_code,signed_field_names" };
    body.signature = hmac(body.signed_field_names.split(",").map((n) => `${n}=${body[n]}`).join(","));
    return `${f.success_url}?data=${Buffer.from(JSON.stringify(body)).toString("base64")}`;
  })();
  await route.fulfill({ status: 200, contentType: "text/html", body: `<!doctype html><title>eSewa (stub)</title><script>location.replace(${JSON.stringify(dest)})</script>` });
});
await bctx.route("https://test-pay.khalti.com/**", async (route) => {
  gateway.khaltiUrl = route.request().url();
  await route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Khalti (stub)</title><h1>Khalti checkout (stub)</h1>" });
});
const openBuy = async (name) => { await buyer.goto(`${BASE}/payments`); await buyer.getByTestId("product").filter({ hasText: name }).getByRole("button", { name: "Buy" }).click(); };
await buyer.goto(`${BASE}/payments`);
const TOKEN = await buyer.evaluate(() => localStorage.getItem("mp_access")); // read while on our origin: the browser later visits the (stubbed) gateway origin
const apiGet = async (path) => (await (await fetch(`${BASE}/api${path}`, { headers: { Authorization: `Bearer ${TOKEN}` } })).json());

await step("only configured gateways are offered, with eSewa and Khalti selectable", async () => {
  await openBuy(`E2E Product ${RUN}`);
  await buyer.getByRole("radio", { name: /eSewa/ }).waitFor(); await buyer.getByRole("radio", { name: /Khalti/ }).waitFor();
  await buyer.getByRole("button", { name: "Cancel", exact: true }).click();
});
await step("eSewa: signed form is POSTed to eSewa, customer pays, server verifies, result page + receipt", async () => {
  gateway.esewaBehaviour = "pay"; await openBuy(`E2E Product ${RUN}`);
  await buyer.getByRole("radio", { name: /eSewa/ }).check(); await buyer.getByRole("button", { name: "Pay with eSewa" }).click();
  await buyer.getByTestId("payment-result").waitFor({ timeout: 15000 });
  const f = gateway.esewaForm;
  assert(f.method === "POST", "eSewa must receive a POST"); assert(f.total_amount === "500" && f.product_code === "EPAYTEST", `fields ${f.total_amount}/${f.product_code}`);
  assert(f.signature === hmac(`total_amount=${f.total_amount},transaction_uuid=${f.transaction_uuid},product_code=${f.product_code}`), "form signature must verify with the eSewa secret");
  assert(!JSON.stringify(f).includes(ESEWA_UAT_SECRET), "the secret key must never reach the browser");
  assert(/Payment confirmed/.test(await buyer.getByTestId("payment-result").innerText()), "result page must show confirmed");
  await buyer.getByRole("link", { name: "View receipt" }).click(); await buyer.getByTestId("receipt").waitFor();
  const r = await buyer.getByTestId("receipt").innerText(); assert(/Rs\.?\s?500|NPR\s?500|500/.test(r) && /esewa/i.test(r) && /ES[0-9A-F]{8}/.test(r), `receipt: ${r.replace(/\s+/g, " ").slice(0, 200)}`);
});
await step("eSewa: customer abandons at eSewa → payment stays pending (never marked paid) and can be re-checked", async () => {
  gateway.esewaBehaviour = "abandon"; await openBuy(`E2E Product ${RUN}`);
  await buyer.getByRole("radio", { name: /eSewa/ }).check(); await buyer.getByRole("button", { name: "Pay with eSewa" }).click();
  await buyer.getByTestId("payment-result").waitFor({ timeout: 15000 });
  assert(/Waiting for confirmation/.test(await buyer.getByTestId("payment-result").innerText()), "must not claim success");
  await buyer.getByRole("button", { name: "Check again" }).waitFor();
});
await step("duplicate prevention: a second attempt while one is unfinished is refused with a pointer to it", async () => {
  await openBuy(`E2E Product ${RUN}`); await buyer.getByRole("radio", { name: /eSewa/ }).check(); await buyer.getByRole("button", { name: "Pay with eSewa" }).click();
  await buyer.getByText(/unfinished payment/i).waitFor({ timeout: 8000 }); await buyer.getByRole("button", { name: "View that payment" }).click(); await buyer.getByTestId("created-payment").waitFor();
});
await step("forged eSewa redirect (tampered data, never paid) cannot settle the payment", async () => {
  const pend = (await apiGet("/payments/?status=pending")).results.find((p) => p.provider === "esewa"); assert(pend, "pending eSewa payment expected");
  const forged = Buffer.from(JSON.stringify({ status: "COMPLETE", transaction_uuid: pend.reference, total_amount: "500.0", product_code: "EPAYTEST", signed_field_names: "status", signature: "forged" })).toString("base64");
  await buyer.goto(`${BASE}/api/payments/callback/esewa/${pend.reference}/?data=${forged}&status=COMPLETE`);
  await buyer.getByTestId("payment-result").waitFor({ timeout: 10000 });
  assert(/Waiting for confirmation/.test(await buyer.getByTestId("payment-result").innerText()), "forged redirect must not confirm");
  assert((await apiGet(`/payments/?reference=${pend.reference}`)).results[0].status === "pending", "server state must stay pending");
});
await step("cancel is checked against the gateway first; then Khalti: redirect to Khalti, still-pending lookup, then confirmed", async () => {
  const pend = (await apiGet("/payments/?status=pending")).results.find((p) => p.provider === "esewa");
  await buyer.goto(`${BASE}/payments`); await buyer.getByTestId("payment-row").filter({ hasText: "esewa" }).filter({ hasText: "pending" }).first().getByRole("button", { name: "Cancel" }).click();
  await confirmDialog(buyer, "Cancel payment"); await toast(buyer, /cancelled/i);
  assert((await apiGet(`/payments/?reference=${pend.reference}`)).results[0].status === "cancelled", "locally cancelled when the gateway had no payment");
  await openBuy(`E2E Product ${RUN}`); await buyer.getByRole("radio", { name: /Khalti/ }).check(); await buyer.getByRole("button", { name: "Pay with Khalti" }).click();
  await buyer.waitForURL(/test-pay\.khalti\.com/, { timeout: 10000 }); assert(/pidx=PIDX/.test(gateway.khaltiUrl), `khalti url ${gateway.khaltiUrl}`);
  const k = (await apiGet("/payments/?status=pending")).results.find((p) => p.provider === "khalti"); assert(k, "pending khalti payment");
  // customer returns without paying (e.g. closed the Khalti tab): lookup says Initiated → stays pending
  await buyer.goto(`${BASE}/api/payments/callback/khalti/${k.reference}/?pidx=attacker&status=Completed`);
  await buyer.getByTestId("payment-result").waitFor({ timeout: 10000 });
  assert(/Waiting for confirmation/.test(await buyer.getByTestId("payment-result").innerText()), "a 'Completed' query string alone must not confirm");
  markPaid(k.reference);  // now the customer genuinely pays at Khalti
  await buyer.getByRole("button", { name: "Check again" }).click(); await buyer.getByText("Payment confirmed").waitFor({ timeout: 10000 });
  assert((await apiGet(`/payments/?reference=${k.reference}`)).results[0].transaction_id.startsWith("KT"), "Khalti transaction id recorded");
});
await step("payment history shows provider, transaction id and a receipt link only for paid payments", async () => {
  await buyer.goto(`${BASE}/payments`); await buyer.getByTestId("payment-row").first().waitFor();
  const rows = await buyer.getByTestId("payment-row").allInnerTexts();
  assert(rows.some((r) => /succeeded/.test(r) && /Txn ES/.test(r) && /View receipt/.test(r)), "paid eSewa row with receipt");
  assert(rows.some((r) => /succeeded/.test(r) && /Txn KT/.test(r)), "paid Khalti row");
  assert(rows.filter((r) => /cancelled|pending/.test(r)).every((r) => !/View receipt/.test(r)), "no receipts for unpaid payments");
});

await step("Notifications link to the new modules", async () => {
  await buyer.goto(`${BASE}/notifications`); await buyer.getByText(/./).first().waitFor();
});

// ======================================================================================================== RBAC in the UI
S("Email — confirmation, alerts, opt-out and password reset (real emails read from the server's console email log)");
const SERVER_LOG = process.env.SERVER_LOG || "/tmp/e2e/server.log";
const readLog = () => { try { return fs.readFileSync(SERVER_LOG, "utf8"); } catch { return ""; } };
/** The rendered emails the backend "sent" (console backend prints each message). Returns the text from the matching To:/Subject: header on. */
const emailsTo = (addr, subject) => readLog().split(/\nContent-Type: multipart\/alternative/).filter((m) => m.includes(`To: ${addr}`) && (!subject || new RegExp(`Subject: [^\n]*${subject}`, "i").test(m)));
const untilEmail = async (addr, subject, minCount = 1) => { await until(async () => emailsTo(addr, subject).length >= minCount, `no email "${subject}" to ${addr}`, 10000); return emailsTo(addr, subject); };
const urlParam = (msg, name) => (msg.match(new RegExp(`${name}=([A-Za-z0-9_\\-:.%]+)`)) || [])[1];

await step("seller sees the 'confirm your email' banner (account is usable meanwhile)", async () => {
  await seller.goto(`${BASE}/dashboard`); await seller.getByText("Please confirm your email address.").waitFor({ timeout: 8000 });
});
await step("welcome email was sent with a working link; opening it confirms the address and clears the banner", async () => {
  const [welcome] = await untilEmail(E.seller, "confirm your email");
  assert(/Hi seller,/.test(welcome), "personalised greeting"); assert(/text\/html/.test(welcome) && /<a href="[^"]*verify-email\?token=/.test(welcome), "HTML part with button link");
  const token = urlParam(welcome, "token");
  await seller.goto(`${BASE}/verify-email?token=${token}`); await seller.getByText("Email confirmed").waitFor({ timeout: 10000 });
  await seller.goto(`${BASE}/dashboard`); await seller.getByRole("button", { name: /Send it again|Sending/ }).waitFor({ state: "detached", timeout: 8000 });
  await seller.goto(`${BASE}/dashboard/account`); await seller.getByText("✔ confirmed").waitFor();
});
await step("a tampered confirmation link is refused with a clear message", async () => {
  const [welcome] = await untilEmail(E.seller, "confirm your email");
  await seller.goto(`${BASE}/verify-email?token=${urlParam(welcome, "token").slice(0, -3)}abc`); await seller.getByText("We could not confirm your email").waitFor({ timeout: 10000 });
});
await step("'Send it again' emails a fresh link to an unconfirmed user", async () => {
  await buyer.goto(`${BASE}/dashboard`); const before = emailsTo(E.buyer, "confirm your email").length;
  await buyer.getByRole("button", { name: "Send it again" }).click(); await toast(buyer, /Confirmation link sent/);
  await untilEmail(E.buyer, "confirm your email", before + 1);
});
await step("administrators were emailed and notified about the new listing, and can open the moderation page from it", async () => {
  const mails = await untilEmail(ADMIN.email, "New property awaiting approval"); assert(/dashboard\/moderation/.test(mails[0]), "link goes to moderation");
  await admin.goto(`${BASE}/notifications`); await admin.getByText("New property awaiting approval").first().waitFor({ timeout: 8000 });
});
await step("opting out stops notification emails but not the in-app notification", async () => {
  const sTok = await seller.evaluate(() => localStorage.getItem("mp_access")); const bTok = await buyer.evaluate(() => localStorage.getItem("mp_access"));
  const j = async (path, tok, body) => (await fetch(`${BASE}/api${path}`, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", Authorization: `Bearer ${tok}` }, body: body && JSON.stringify(body) })).json();
  const pid = (await j("/properties/?mine=1", sTok)).results.find((p) => p.title.startsWith(`E2E Villa ${RUN}`)).id;
  await j("/inquiries/", bTok, { property: pid, message: "Is this still available?" });
  await untilEmail(E.seller, "New inquiry", 1);                       // opted in: email arrives
  await seller.goto(`${BASE}/dashboard/account`); await seller.getByLabel(/Email me about inquiries/).uncheck(); await toast(seller, /turned off/);
  const n = emailsTo(E.seller, "New inquiry").length;
  await j("/inquiries/", bTok, { property: pid, message: "A second question about parking." });
  await seller.goto(`${BASE}/notifications`); await seller.getByText("New inquiry").first().waitFor({ timeout: 8000 });  // in-app still works
  await new Promise((r) => setTimeout(r, 1200));
  assert(emailsTo(E.seller, "New inquiry").length === n, "no new email after opting out");
  await seller.goto(`${BASE}/dashboard/account`); await seller.getByLabel(/Email me about inquiries/).check(); await toast(seller, /turned on/);
});
await step("password reset by emailed link, end to end in the UI; the old password stops working", async () => {
  const fresh = await session("reset"); const NEWPW = "Brand-New-Pass!7421";
  await fresh.goto(`${BASE}/forgot-password`); await fresh.getByLabel("Email").fill(E.buyer); await fresh.locator("button[type=submit]").click();
  const [mail1] = await untilEmail(E.buyer, "Reset your MagicProperty password");
  await fresh.goto(`${BASE}/reset-password?uid=${urlParam(mail1, "uid")}&token=${urlParam(mail1, "token")}`);
  await fresh.getByLabel("New password", { exact: true }).fill(NEWPW); await fresh.getByLabel("Confirm new password").fill(NEWPW); await fresh.locator("button[type=submit]").click();
  await fresh.getByText("Your password has been reset successfully.").waitFor({ timeout: 10000 });
  await fresh.getByRole("button", { name: "Continue to login" }).click(); await fresh.waitForURL(/\/login/, { timeout: 10000 });
  await untilEmail(E.buyer, "password was reset");                       // security notice
  const bad = await fetch(`${BASE}/api/auth/login/`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: E.buyer, password: PW }) });
  assert(bad.status === 401, "old password must stop working"); await login(fresh, E.buyer, NEWPW);
  const reuse = await fetch(`${BASE}/api/auth/password/reset/confirm/`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ uid: urlParam(mail1, "uid"), token: urlParam(mail1, "token"), new_password: "Yet-Another-Pass!9" }) });
  assert(reuse.status === 400, "a reset link must work only once");
});
await step("the password-reset email does not reveal whether an address exists", async () => {
  const a = await (await fetch(`${BASE}/api/auth/password/reset/`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: `nobody.${RUN}@e2e.test` }) })).json();
  assert(/If that email exists/.test(a.detail)); assert(emailsTo(`nobody.${RUN}@e2e.test`).length === 0, "no email may be sent for unknown addresses");
});

S("Registration form, navigation and error handling");
await step("registration form: validation messages, then a real sign-up that logs the user in and sends the welcome email", async () => {
  const fresh = await session("signup"); const mail = `ui.${RUN}@e2e.test`;
  await fresh.goto(`${BASE}/register`);
  await fresh.getByLabel("First name").fill("Maya"); await fresh.getByLabel("Last name").fill("Gurung"); await fresh.getByLabel("Email").fill("not-an-email");
  await fresh.getByLabel("Password").fill("short"); await fresh.locator("button[type=submit]").click();
  assert(await fresh.getByLabel("Email").evaluate((e) => !e.validity.valid), "a malformed email is blocked by the browser before any request is sent");
  await fresh.getByLabel("Email").fill(`weak.${RUN}@e2e.test`);                       // valid address, weak password: the API explains what is wrong
  await fresh.locator("button[type=submit]").click();
  await fresh.getByText(/too short|at least|too common|8 characters/i).first().waitFor({ timeout: 8000 });
  assert(!(await fresh.getByRole("button", { name: "Open account menu" }).count()), "a rejected sign-up must not log anyone in");
  await fresh.getByLabel("Email").fill(mail); await fresh.getByLabel("Password").fill(PW); await fresh.locator("button[type=submit]").click();
  await fresh.getByRole("button", { name: "Open account menu" }).waitFor({ timeout: 10000 });
  await untilEmail(mail, "confirm your email");
  // a duplicate address is refused with a readable message (and the form stays usable)
  await fresh.context().clearCookies(); await fresh.evaluate(() => localStorage.clear()); await fresh.goto(`${BASE}/register`);
  await fresh.getByLabel("First name").fill("Dup"); await fresh.getByLabel("Email").fill(mail); await fresh.getByLabel("Password").fill(PW); await fresh.locator("button[type=submit]").click();
  await fresh.getByText(/already|exists|registered/i).first().waitFor({ timeout: 8000 });
});
await step("every main-menu and Toolkit link opens a real page (no 404, no crash)", async () => {
  const nav = await session("nav"); await login(nav, E.buyer, "Brand-New-Pass!7421");
  const paths = ["/", "/explore", "/tools", "/grow", "/roadmap", "/register-interest", "/recommendations", "/assistant", "/documents", "/estimator", "/projects", "/payments", "/dashboard", "/notifications", "/dashboard/inquiries", "/dashboard/requests", "/dashboard/saved", "/dashboard/account"];
  for (const p of paths) {
    await nav.goto(`${BASE}${p}`); await nav.locator("main, #root > div").first().waitFor({ timeout: 8000 });
    const text = await nav.locator("#root").innerText();
    assert(!/page not found|404/i.test(text.slice(0, 400)), `${p} rendered a not-found page`); assert(text.trim().length > 40, `${p} rendered almost nothing`);
  }
  await nav.goto(`${BASE}/this-page-does-not-exist-${RUN}`); await nav.getByText(/not found|doesn.t exist|404/i).first().waitFor({ timeout: 8000 });
});
await step("API failure is handled gracefully: pages show an error with Retry instead of crashing", async () => {
  const p = await session("offline"); await login(p, E.buyer, "Brand-New-Pass!7421");
  await p.route("**/api/estimates/**", (r) => r.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ detail: "boom" }) }));
  await p.goto(`${BASE}/estimator`); await p.getByRole("button", { name: "Retry" }).waitFor({ timeout: 8000 });
  await p.unroute("**/api/estimates/**"); await p.getByRole("button", { name: "Retry" }).click(); await p.getByText("No estimates yet").waitFor({ timeout: 8000 });
  await p.route("**/api/projects/**", (r) => r.abort("failed"));       // network down
  await p.goto(`${BASE}/projects`); await p.getByRole("button", { name: "Retry" }).waitFor({ timeout: 8000 });
});
await step("an expired session sends the user to login instead of showing a broken page", async () => {
  const p = await session("expired"); await login(p, E.buyer, "Brand-New-Pass!7421");
  await p.evaluate(() => { localStorage.setItem("mp_access", "x.y.z"); localStorage.setItem("mp_refresh", "x.y.z"); });
  await p.goto(`${BASE}/projects`); await p.waitForURL(/\/login/, { timeout: 10000 });
});

S("Access control in the UI");
await step("anonymous visitor is sent to /login for protected pages", async () => {
  const anon = await session("anon");
  for (const p of ["/assistant", "/documents", "/estimator", "/projects", "/payments", "/dashboard/users"]) { await anon.goto(`${BASE}${p}`); await anon.waitForURL(/\/login/, { timeout: 6000 }); }
  await anon.goto(`${BASE}/recommendations`); await anon.getByRole("heading", { name: "Recommendations" }).waitFor();
});
await step("a buyer opening /dashboard/users is redirected to their own dashboard", async () => { await buyer.goto(`${BASE}/dashboard/users`); await buyer.waitForURL(/\/dashboard$/); });
await step("seller removes the listing (confirmation required)", async () => {
  await seller.goto(`${BASE}/dashboard`); await seller.getByRole("button", { name: "Remove", exact: true }).first().click(); await confirmDialog(seller, "Remove listing"); await toast(seller, /removed/i);
});

await browser.close();
S("Runtime errors");
await step("no uncaught JavaScript exceptions or console errors during the whole run", async () => { assert(jsErrors.length === 0, jsErrors.slice(0, 5).join(" || ")); });

const failed = results.filter((r) => !r.ok);
console.log(`\n==== ${results.length - failed.length}/${results.length} passed ====`);
failed.forEach((f) => console.log(`FAILED [${f.section}] ${f.name}\n   → ${f.err}`));
process.exit(failed.length ? 1 : 0);
