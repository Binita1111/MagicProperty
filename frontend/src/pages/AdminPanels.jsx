import { useState } from "react";
import * as api from "../lib/api";
import { money, timeAgo } from "../lib/meta";
import { BASES, BUILDING_TYPES, COST_CATEGORIES, QUALITIES } from "../lib/estimation";
import { useAsync } from "../lib/useAsync";
import { useAuth } from "../components/AuthProvider";
import { Async, Chip, Empty, Field, Pager, Stars, StatusPill } from "../components/bits";
import Crud from "../components/Crud";
import { useUI } from "../components/UIProvider";

const slugify = (s) => String(s).toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "item";

/* ------------------------------------------------------------------ overview */
function Tile({ label, value, sub }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-bold uppercase tracking-wider text-muted">{label}</p>
      <p className="text-2xl font-extrabold" data-testid={`stat-${label}`}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
    </div>
  );
}

export function OverviewPanel() {
  const stats = useAsync(api.getAdminStats, []);
  return (
    <Async state={stats} skeletons={2}>
      {(s) => (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile label="Users" value={s.users} sub={Object.entries(s.users_by_role).map(([r, n]) => `${n} ${r}`).join(" · ")} />
            <Tile label="Properties" value={Object.values(s.properties).reduce((a, b) => a + b, 0)} sub={Object.entries(s.properties).map(([k, n]) => `${n} ${k}`).join(" · ")} />
            <Tile label="Professionals" value={s.providers} sub={`${s.unverified_providers} awaiting verification`} />
            <Tile label="Revenue" value={money(s.revenue_npr)} sub="Succeeded sandbox payments" />
            <Tile label="Inquiries" value={s.inquiries} />
            <Tile label="Service requests" value={s.service_requests} />
            <Tile label="Reviews" value={s.reviews.total} sub={`${s.reviews.hidden} hidden`} />
            <Tile label="Payments" value={Object.values(s.payments).reduce((a, b) => a + b, 0)} sub={Object.entries(s.payments).map(([k, n]) => `${n} ${k}`).join(" · ")} />
            <Tile label="Documents" value={s.documents} />
            <Tile label="Estimates" value={s.estimates} />
            <Tile label="Projects" value={s.projects} />
            <Tile label="Chats" value={s.conversations}
              sub={`${s.chatbot.ai_answers} AI · ${s.chatbot.fallback_answers} fallback · ${(s.chatbot.input_tokens + s.chatbot.output_tokens).toLocaleString()} tokens · ${s.chatbot.configured ? `${s.chatbot.provider}${s.chatbot.model ? ` / ${s.chatbot.model}` : ""}` : "AI not configured"}${s.chatbot.breaker_open ? " · PAUSED after failures" : ""}`} />
          </div>
          <section className="card p-4" aria-label="Recent admin actions">
            <h2 className="font-extrabold">Recent admin actions</h2>
            {s.recent_admin_actions.length === 0 ? <p className="mt-1 text-sm text-muted">No admin actions recorded yet.</p> : (
              <ul className="mt-2 divide-y divide-line text-sm">
                {s.recent_admin_actions.map((a, i) => <li key={i} className="flex justify-between gap-2 py-1.5"><span><strong>{a.action}</strong> · {a.target}</span><span className="text-xs text-muted">{timeAgo(a.created_at)}</span></li>)}
              </ul>
            )}
          </section>
        </div>
      )}
    </Async>
  );
}

/* ------------------------------------------------------------------ users */
const ROLES = ["buyer", "seller", "provider", "admin"];

export function UsersPanel() {
  const { user: me } = useAuth();
  const { toast, confirm } = useUI();
  const [page, setPage] = useState(1);
  const [role, setRole] = useState("");
  const [active, setActive] = useState("");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const state = useAsync(() => api.adminListUsers({ page, role, is_active: active, search }), [page, role, active, search]);

  async function change(u, data, what) {
    if (!(await confirm({ title: `${what} for ${u.email}?`, confirmLabel: "Yes, continue", danger: data.is_active === false }))) return;
    try { await api.adminUpdateUser(u.id, data); toast("User updated"); state.reload(); } catch (x) { toast(x.message); }
  }

  return (
    <section className="space-y-3" aria-label="Users">
      <div className="flex flex-wrap items-end gap-3">
        <Field id="u-role" as="select" label="Role" value={role} onChange={(e) => { setPage(1); setRole(e.target.value); }} className="w-36">
          <option value="">All roles</option>{ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
        </Field>
        <Field id="u-active" as="select" label="Status" value={active} onChange={(e) => { setPage(1); setActive(e.target.value); }} className="w-36">
          <option value="">All</option><option value="true">Active</option><option value="false">Deactivated</option>
        </Field>
        <form role="search" className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); setPage(1); setSearch(q.trim()); }}>
          <Field id="u-q" label="Search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Email or name" />
          <button className="btn border border-line bg-white">Search</button>
        </form>
      </div>
      <Async state={state} empty={null} isEmpty={() => false}>
        {(d) => d.results.length === 0 ? <Empty icon="👥" title="No users match">Try different filters.</Empty> : (
          <>
            <div className="card overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-sm">
                <thead className="text-xs uppercase tracking-wider text-muted"><tr><th className="px-3 py-2">User</th><th className="px-3 py-2">Role</th><th className="px-3 py-2">Joined</th><th className="px-3 py-2">Status</th><th className="px-3 py-2 text-right">Action</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {d.results.map((u) => {
                    const self = u.id === me?.id;
                    return (
                      <tr key={u.id} data-testid="user-row">
                        <td className="px-3 py-2"><p className="font-semibold">{u.email}</p><p className="text-xs text-muted">{[u.first_name, u.last_name].filter(Boolean).join(" ") || "—"}</p></td>
                        <td className="px-3 py-2">
                          <label className="sr-only" htmlFor={`role-${u.id}`}>Role for {u.email}</label>
                          <select id={`role-${u.id}`} className="input !w-auto !py-1" value={u.role} disabled={self}
                            onChange={(e) => change(u, { role: e.target.value }, `Change role to ${e.target.value}`)}>
                            {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                          </select>
                        </td>
                        <td className="px-3 py-2 text-xs text-muted">{timeAgo(u.date_joined)}</td>
                        <td className="px-3 py-2"><StatusPill status={u.is_active ? "active" : "inactive"} /></td>
                        <td className="px-3 py-2 text-right">
                          <button className="btn border border-line disabled:opacity-40" disabled={self}
                            onClick={() => change(u, { is_active: !u.is_active }, u.is_active ? "Deactivate account" : "Reactivate account")}>
                            {u.is_active ? "Deactivate" : "Reactivate"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pager page={page} count={d.count} onPage={setPage} />
          </>
        )}
      </Async>
    </section>
  );
}

/* ------------------------------------------------------------------ reviews */
export function ReviewsPanel() {
  const { toast, confirm, ask } = useUI();
  const [page, setPage] = useState(1);
  const [rating, setRating] = useState("");
  const state = useAsync(() => api.adminListReviews({ page, rating }), [page, rating]);

  async function hide(r) {
    const note = await ask({ title: "Hide this review", label: "Reason (kept in the audit log)", confirmLabel: "Hide review", danger: true });
    if (!note) return;
    try { await api.hideReview(r.id, note); toast("Review hidden"); state.reload(); } catch (x) { toast(x.message); }
  }
  async function unhide(r) { try { await api.unhideReview(r.id); toast("Review restored"); state.reload(); } catch (x) { toast(x.message); } }
  async function remove(r) {
    if (!(await confirm({ title: "Delete this review permanently?", confirmLabel: "Delete", danger: true }))) return;
    try { await api.deleteReview(r.id); toast("Review deleted"); state.reload(); } catch (x) { toast(x.message); }
  }

  return (
    <section className="space-y-3" aria-label="Review moderation">
      <Field id="rv-rating" as="select" label="Rating" value={rating} onChange={(e) => { setPage(1); setRating(e.target.value); }} className="w-40">
        <option value="">All ratings</option>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} stars</option>)}
      </Field>
      <Async state={state} isEmpty={() => false}>
        {(d) => d.results.length === 0 ? <Empty icon="⭐" title="No reviews">Reviews will appear here for moderation.</Empty> : (
          <>
            <ul className="space-y-2">
              {d.results.map((r) => (
                <li key={r.id} className="card space-y-1 p-3 text-sm" data-testid="review-row">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-2 font-bold"><Stars value={r.rating} /> {r.author_name || "User"} <Chip>{r.property ? `Property #${r.property}` : `Professional #${r.provider}`}</Chip></p>
                    <StatusPill status={r.is_hidden ? "hidden" : "visible"} />
                  </div>
                  <p className="text-muted">{r.comment || <em>No comment</em>}</p>
                  {r.is_hidden && r.moderation_note && <p className="text-xs text-warn">Moderation note: {r.moderation_note}</p>}
                  <div className="flex gap-2 pt-1">
                    {r.is_hidden ? <button className="btn border border-line" onClick={() => unhide(r)}>Restore</button> : <button className="btn border border-line" onClick={() => hide(r)}>Hide</button>}
                    <button className="btn border border-line text-red-700" onClick={() => remove(r)}>Delete</button>
                  </div>
                </li>
              ))}
            </ul>
            <Pager page={page} count={d.count} onPage={setPage} />
          </>
        )}
      </Async>
    </section>
  );
}

/* ------------------------------------------------------------------ catalogue panels (schema-driven) */
const CAT_KINDS = [["property_type", "Property type"], ["provider_type", "Professional type"], ["material", "Construction material"], ["feature", "Platform feature"]];

export function CategoriesPanel() {
  const state = useAsync(api.getAllCategories, []);
  return (
    <Crud title="Categories" hint="Property types and professional types shown in dropdowns across the site." state={state} rowLabel={(r) => r.name}
      fields={[
        { name: "name", label: "Name", required: true },
        { name: "kind", label: "Kind", type: "select", required: true, options: CAT_KINDS },
        { name: "description", label: "Description", type: "textarea", table: false },
        { name: "is_active", label: "Active", type: "checkbox" },
      ]}
      blank={{ is_active: true }}
      transform={(out) => ({ ...out, slug: slugify(`${out.kind}-${out.name}`) })}
      onCreate={api.createCategory} onUpdate={api.updateCategory} onDelete={api.deleteCategory} />
  );
}

export function DocCategoriesPanel() {
  const state = useAsync(api.getDocumentCategories, []);
  return (
    <Crud title="Document categories" hint="Users must pick one of these when uploading a document." state={state} rowLabel={(r) => r.name}
      fields={[
        { name: "name", label: "Name", required: true },
        { name: "kind", label: "Kind", type: "select", required: true, options: [["contract_template", "Contract template"], ["property_document", "Property document"], ["legal", "Legal document"], ["other", "Other"]] },
        { name: "is_active", label: "Active", type: "checkbox" },
      ]}
      blank={{ is_active: true, kind: "other" }}
      transform={(out) => ({ ...out, slug: slugify(out.name) })}
      onCreate={api.createDocumentCategory} onUpdate={api.updateDocumentCategory} onDelete={api.deleteDocumentCategory} />
  );
}

export function RatesPanel() {
  const state = useAsync(api.listRates, []);
  return (
    <Crud title="Cost rates" hint="Rates used by the estimator. Leave district / type / quality blank for a default that applies everywhere. Always record the source and date." state={state}
      rowLabel={(r) => `${r.category} rate`}
      fields={[
        { name: "category", label: "Cost item", type: "select", required: true, options: COST_CATEGORIES },
        { name: "rate_npr", label: "Rate (NPR)", type: "number", step: "0.01", required: true },
        { name: "basis", label: "Basis", type: "select", required: true, options: BASES },
        { name: "district", label: "District (blank = all)" },
        { name: "building_type", label: "Building type (blank = any)", type: "select", options: BUILDING_TYPES },
        { name: "quality", label: "Quality (blank = any)", type: "select", options: QUALITIES },
        { name: "source", label: "Source", required: true, hint: "e.g. Supplier price list, municipal schedule, survey" },
        { name: "effective_date", label: "Effective date", type: "date", required: true },
        { name: "is_active", label: "Active", type: "checkbox", table: false },
      ]}
      blank={{ is_active: true, basis: "per_sqft_builtup" }}
      onCreate={api.createRate} onUpdate={api.updateRate} onDelete={api.deleteRate} />
  );
}

export function StageTemplatesPanel() {
  const state = useAsync(api.listStageTemplates, []);
  return (
    <Crud title="Construction stage templates" hint="New projects copy these stages (and their checklists). Existing projects are not changed." state={state} rowLabel={(r) => r.name}
      fields={[
        { name: "order", label: "Order", type: "number", required: true },
        { name: "name", label: "Stage name", required: true },
        { name: "description", label: "Description", type: "textarea", table: false },
        { name: "default_checklist", label: "Default tasks", type: "lines", hint: "One task per line" },
        { name: "estimated_days", label: "Estimated days", type: "number" },
        { name: "is_active", label: "Active", type: "checkbox" },
      ]}
      blank={{ is_active: true, estimated_days: 0 }}
      transform={(o) => ({ ...o, estimated_days: o.estimated_days ?? 0 })}
      onCreate={api.createStageTemplate} onUpdate={api.updateStageTemplate} onDelete={api.deleteStageTemplate} />
  );
}

export function ProductsPanel() {
  const state = useAsync(api.adminListPaymentProducts, []);
  return (
    <Crud title="Payment products" hint="What users can buy. Prices are always taken from here by the server." state={state} rowLabel={(r) => r.name}
      fields={[
        { name: "code", label: "Code", required: true, hint: "Lowercase letters, numbers and hyphens. Cannot be reused." },
        { name: "name", label: "Name", required: true },
        { name: "description", label: "Description", type: "textarea", table: false },
        { name: "purpose", label: "Purpose", type: "select", required: true, options: [["premium_provider", "Premium professional listing"], ["featured_property", "Featured property listing"], ["document_package", "Paid document package"], ["premium_estimate", "Premium construction estimate"], ["other", "Other"]] },
        { name: "amount", label: "Price (NPR)", type: "number", step: "0.01", required: true },
        { name: "is_active", label: "Active", type: "checkbox" },
      ]}
      blank={{ is_active: true, purpose: "other" }}
      onCreate={api.createPaymentProduct} onUpdate={api.updatePaymentProduct} onDelete={api.deletePaymentProduct} />
  );
}

/* ------------------------------------------------------------------ all payments (read-only) */
export function PaymentsAdminPanel() {
  const [status, setStatus] = useState("");
  const state = useAsync(() => api.listPayments({ status }), [status]);
  return (
    <section className="space-y-3" aria-label="All payments">
      <Field id="ap-status" as="select" label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className="w-40">
        <option value="">All</option>{["pending", "succeeded", "failed", "cancelled"].map((s) => <option key={s} value={s}>{s}</option>)}
      </Field>
      <Async state={state} empty={<Empty icon="🧾" title="No payments">Transactions will be listed here.</Empty>}>
        {(xs) => (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wider text-muted"><tr><th className="px-3 py-2">Reference</th><th className="px-3 py-2">Product</th><th className="px-3 py-2 text-right">Amount</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">When</th></tr></thead>
              <tbody className="divide-y divide-line">
                {xs.map((p) => (
                  <tr key={p.id} data-testid="admin-payment-row"><td className="px-3 py-2 font-mono text-xs">{p.reference}</td><td className="px-3 py-2">{p.product_name}</td>
                    <td className="px-3 py-2 text-right">{money(p.amount, p.currency)}</td><td className="px-3 py-2"><StatusPill status={p.status} /></td><td className="px-3 py-2 text-xs text-muted">{timeAgo(p.created_at)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Async>
    </section>
  );
}
