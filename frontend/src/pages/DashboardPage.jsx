import { useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import * as api from "../lib/api";
import { detailHref, money, timeAgo } from "../lib/meta";
import { useAsync } from "../lib/useAsync";
import { useSeo } from "../lib/seo";
import { useAuth } from "../components/AuthProvider";
import FeedCard from "../components/FeedCard";
import { Async, Empty, Notice, StatusPill } from "../components/bits";
import { useUI } from "../components/UIProvider";
import { CategoriesPanel, DocCategoriesPanel, OverviewPanel, PaymentsAdminPanel, ProductsPanel, RatesPanel, ReviewsPanel, StageTemplatesPanel, UsersPanel } from "./AdminPanels";


const Row = ({ children }) => <li className="card p-4 text-sm">{children}</li>;

// ---------------------------------------------------------------- my listings
function Listings() {
  const { user, provider, canPostProperty, canPostService } = useAuth();
  const { toast, openCreate, openEdit, confirm, version } = useUI();
  const props = useAsync(api.myProperties, [version], { enabled: canPostProperty });
  const svcs = useAsync(api.myListings, [version, provider?.id], { enabled: canPostService && !!provider });

  async function act(fn, ok) {
    try { await fn(); toast(ok); props.reload(); svcs.reload(); } catch (e) { toast(e.message); }
  }

  if (!canPostProperty && !canPostService) {
    return <Empty icon="🏠" title="Buyer account">Buyers browse, save and send inquiries. Register a seller or professional account to list things.</Empty>;
  }
  return (
    <div className="space-y-6">
      {canPostProperty && (
        <section aria-label="My properties" className="space-y-3">
          <div className="flex items-center justify-between"><h2 className="font-extrabold">My properties</h2>
            <button className="btn btn-primary" onClick={() => openCreate("property")}>＋ Add property</button></div>
          <Async state={props} empty={<Empty icon="🏠" title="No properties yet">Add your first listing — an administrator approves it before buyers see it.</Empty>}>
            {(xs) => (
              <ul className="space-y-3">
                {xs.map((p) => (
                  <Row key={p.id}>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={detailHref("property", p.id)} className="font-bold hover:text-brand">{p.title}</Link>
                      <StatusPill status={p.status} /><span className="text-muted">{money(p.price)} · {p.location_label}</span>
                    </div>
                    {p.status === "rejected" && <p className="mt-1 text-red-800">Rejected: {p.rejection_reason}</p>}
                    <div className="mt-2 flex flex-wrap gap-2">
                      {p.status === "approved" && <button className="btn border border-line" onClick={() => act(() => api.setPropertyStatus(p.id, "sold"), "Marked sold")}>Mark sold</button>}
                      {(p.status === "approved" || p.status === "pending") && <button className="btn border border-line" onClick={() => act(() => api.setPropertyStatus(p.id, "inactive"), "Deactivated")}>Deactivate</button>}
                      {p.status === "inactive" && <button className="btn border border-line" onClick={() => act(() => api.setPropertyStatus(p.id, "pending"), "Resubmitted for approval")}>Resubmit</button>}
                      <button className="btn border border-line" onClick={() => openEdit(p)}>Edit</button>
                      {p.status !== "inactive" && (
                        <button className="btn border border-line text-red-700" onClick={async () => {
                          if (await confirm({ title: `Remove “${p.title}”?`, body: "It disappears from public view and is kept as inactive. You can resubmit it later.", confirmLabel: "Remove listing", danger: true }))
                            act(() => api.deleteProperty(p.id), "Listing removed");
                        }}>Remove</button>
                      )}
                    </div>
                  </Row>
                ))}
              </ul>
            )}
          </Async>
        </section>
      )}
      {canPostService && (
        <section aria-label="My services" className="space-y-3">
          <div className="flex items-center justify-between"><h2 className="font-extrabold">My professional profile & services</h2>
            <button className="btn btn-primary" onClick={() => openCreate(provider ? "service" : "professional")}>
              {provider ? "＋ Add service" : "Create profile"}</button></div>
          {!provider ? <Empty icon="🧰" title="No professional profile">Create one to list services and appear under Professionals.</Empty> : (
            <>
              <Row>
                <Link to={detailHref("professional", provider.id)} className="font-bold hover:text-brand">{provider.title}</Link>{" "}
                {provider.is_verified ? <span className="font-semibold text-ok">✔ Verified</span> : <span className="text-warn">Awaiting verification</span>}
                <p className="text-muted">{provider.categories.join(", ")} · {provider.experience_yrs} yrs {provider.location_label ? `· ${provider.location_label}` : ""}</p>
              </Row>
              <Async state={svcs} empty={<Notice>No services yet — add one so customers can request it.</Notice>}>
                {(xs) => (
                  <ul className="space-y-3">
                    {xs.map((s) => (
                      <Row key={s.id}>
                        <div className="flex flex-wrap items-center gap-2">
                          <Link to={detailHref("service", s.id)} className="font-bold hover:text-brand">{s.title}</Link>
                          <StatusPill status={s.status} /><span className="text-muted">{s.category} · {s.price != null ? `from ${money(s.price)}` : "price on request"}</span>
                          <button className="btn btn-ghost ml-auto !py-1" onClick={() => act(() => api.setListingActive(s.id, s.status !== "active"), s.status === "active" ? "Service paused" : "Service active")}>
                            {s.status === "active" ? "Pause" : "Activate"}</button>
                        </div>
                      </Row>
                    ))}
                  </ul>
                )}
              </Async>
            </>
          )}
        </section>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- inquiries
function InquiryItem({ i, mine, onChange }) {
  const { toast } = useUI();
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const received = i.buyer !== mine;
  async function run(fn, ok) {
    setBusy(true);
    try { await fn(); toast(ok); onChange(); } catch (e) { toast(e.fieldErrors?.response || e.message); } finally { setBusy(false); }
  }
  return (
    <Row>
      <div className="flex flex-wrap items-center gap-2">
        <Link to={detailHref("property", i.property)} className="font-bold hover:text-brand">{i.property_title}</Link>
        <StatusPill status={i.status} /><span className="text-xs text-muted">{received ? `from ${i.buyer_email}` : "sent by you"} · {timeAgo(i.created_at)}</span>
      </div>
      <p className="mt-1">{i.message}</p>
      {i.contact_phone && <p className="text-xs text-muted">Phone: {i.contact_phone}</p>}
      {i.response && <p className="mt-2 rounded-lg bg-brand-50 p-2 text-brand"><b>Reply:</b> {i.response}</p>}
      {i.status !== "closed" && (
        <div className="mt-2 space-y-2">
          {received && (
            <div className="flex gap-2">
              <input className="input" aria-label="Reply" placeholder="Write a reply…" value={reply} onChange={(e) => setReply(e.target.value)} />
              <button disabled={busy || !reply.trim()} className="btn btn-primary disabled:opacity-60"
                onClick={() => run(() => api.respondInquiry(i.id, reply.trim()).then(() => setReply("")), "Reply sent")}>Reply</button>
            </div>
          )}
          <button disabled={busy} className="text-xs text-muted hover:text-ink" onClick={() => run(() => api.closeInquiry(i.id), "Inquiry closed")}>Close inquiry</button>
        </div>
      )}
    </Row>
  );
}

function Inquiries() {
  const { user } = useAuth();
  const [box, setBox] = useState(user.role === "seller" ? "received" : "sent");
  const state = useAsync(() => api.getInquiries(box), [box]);
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        {[["received", "Received"], ["sent", "Sent"]].map(([k, l]) => (
          <button key={k} onClick={() => setBox(k)} aria-pressed={box === k}
            className={`btn border ${box === k ? "border-brand bg-brand text-white" : "border-line bg-white"}`}>{l}</button>
        ))}
      </div>
      <Async state={state} empty={<Empty icon="💬" title={`No ${box} inquiries`}>{box === "sent" ? "Open a property and send the owner a message." : "When buyers ask about your properties they appear here."}</Empty>}>
        {(xs) => <ul className="space-y-3">{xs.map((i) => <InquiryItem key={i.id} i={i} mine={user.id} onChange={state.reload} />)}</ul>}
      </Async>
    </div>
  );
}

// ---------------------------------------------------------------- service requests
function Requests() {
  const { user } = useAuth();
  const { toast } = useUI();
  const state = useAsync(api.getServiceRequests, []);
  async function set(id, status) {
    try { await api.setRequestStatus(id, status); toast(`Request ${status}`); state.reload(); } catch (e) { toast(e.message); }
  }
  return (
    <Async state={state} empty={<Empty icon="🛠️" title="No service requests">Request a service from any service page, or wait for customers to request yours.</Empty>}>
      {(xs) => (
        <ul className="space-y-3">
          {xs.map((r) => {
            const mine = r.requester === user.id;
            const open = r.status === "pending" || r.status === "accepted";
            return (
              <Row key={r.id}>
                <div className="flex flex-wrap items-center gap-2">
                  <Link to={detailHref("service", r.listing)} className="font-bold hover:text-brand">{r.listing_title}</Link>
                  <StatusPill status={r.status} /><span className="text-xs text-muted">{mine ? "requested by you" : "incoming request"} · {timeAgo(r.created_at)}</span>
                </div>
                <p className="mt-1">{r.message}</p>
                {r.district && <p className="text-xs text-muted">District: {r.district}</p>}
                {open && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {mine ? <button className="btn border border-line" onClick={() => set(r.id, "cancelled")}>Cancel</button> : (
                      <>
                        {r.status === "pending" && <button className="btn btn-primary" onClick={() => set(r.id, "accepted")}>Accept</button>}
                        {r.status === "pending" && <button className="btn border border-line" onClick={() => set(r.id, "rejected")}>Reject</button>}
                        {r.status === "accepted" && <button className="btn btn-primary" onClick={() => set(r.id, "completed")}>Mark completed</button>}
                      </>
                    )}
                  </div>
                )}
              </Row>
            );
          })}
        </ul>
      )}
    </Async>
  );
}

// ---------------------------------------------------------------- saved
function Saved() {
  const state = useAsync(api.getFavorites, []);
  return (
    <Async state={state} empty={<Empty icon="☆" title="Nothing saved yet">Tap “Save” on a property to keep it here.</Empty>}>
      {(xs) => <div className="space-y-4">{xs.map((p) => <FeedCard key={p.id} card={{ ...p, liked: true }} />)}</div>}
    </Async>
  );
}

// ---------------------------------------------------------------- account
/** Reminder shown until the user opens the link we emailed them. Not required to use the site. */
function VerifyBanner() {
  const { user } = useAuth();
  const { toast } = useUI();
  const [busy, setBusy] = useState(false);
  if (!user || user.email_verified !== false) return null;
  async function resend() {
    setBusy(true);
    try { await api.resendVerification(); toast(`Confirmation link sent to ${user.email}`); } catch (x) { toast(x.message); } finally { setBusy(false); }
  }
  return (
    <Notice>
      <span className="font-semibold">Please confirm your email address.</span> We sent a link to {user.email}.{" "}
      <button type="button" className="font-semibold underline disabled:opacity-60" disabled={busy} onClick={resend}>{busy ? "Sending…" : "Send it again"}</button>
    </Notice>
  );
}

function Account() {
  const { user, refreshUser } = useAuth();
  const { toast } = useUI();
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailOn, setEmailOn] = useState(user.email_notifications !== false); // flips instantly; reverts if the server refuses
  async function toggleEmails(on) {
    setEmailOn(on); setEmailBusy(true);
    try { await api.updateMe({ email_notifications: on }); await refreshUser(); toast(on ? "Notification emails turned on" : "Notification emails turned off"); }
    catch (x) { setEmailOn(!on); toast(x.message); } finally { setEmailBusy(false); }
  }
  const [v, setV] = useState({ first_name: user.first_name, last_name: user.last_name, phone: user.phone, district: user.profile?.district ?? "", address: user.profile?.address ?? "", bio: user.profile?.bio ?? "" });
  const [pw, setPw] = useState({ old_password: "", new_password: "" });
  const [errs, setErrs] = useState({});
  const [pwErr, setPwErr] = useState(null);
  const set = (k) => (e) => setV((s) => ({ ...s, [k]: e.target.value }));

  async function save(e) {
    e.preventDefault(); setErrs({});
    try {
      await api.updateMe({ first_name: v.first_name, last_name: v.last_name, phone: v.phone, profile: { district: v.district, address: v.address, bio: v.bio } });
      await refreshUser(); toast("Profile saved");
    } catch (x) { setErrs(x.fieldErrors); toast(x.message); }
  }
  async function changePw(e) {
    e.preventDefault(); setPwErr(null);
    try { await api.changePassword(pw.old_password, pw.new_password); setPw({ old_password: "", new_password: "" }); toast("Password changed"); }
    catch (x) { setPwErr(x.fieldErrors.old_password || x.fieldErrors.new_password || x.message); }
  }
  const f = (k, label, extra = {}) => (
    <div><label className="label" htmlFor={`a-${k}`}>{label}</label>
      <input id={`a-${k}`} className="input" value={v[k]} onChange={set(k)} {...extra} />
      {errs[k] && <p className="mt-1 text-xs text-red-700">{errs[k]}</p>}</div>
  );
  return (
    <div className="space-y-4">
      <form onSubmit={save} className="card space-y-3 p-5">
        <h2 className="font-extrabold">Profile</h2>
        <p className="text-sm text-muted">{user.email} · {user.role}</p>
        <div className="grid gap-3 sm:grid-cols-2">{f("first_name", "First name")}{f("last_name", "Last name")}{f("phone", "Phone")}{f("district", "District")}</div>
        {f("address", "Address")}{f("bio", "About you")}
        <button className="btn btn-primary">Save</button>
      </form>
      <section className="card space-y-3 p-5" aria-label="Email settings">
        <h2 className="font-extrabold">Email</h2>
        <p className="text-sm">{user.email} · {user.email_verified ? <span className="font-semibold text-ok">✔ confirmed</span> : <span className="font-semibold text-warn">not confirmed yet</span>}</p>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={emailOn} disabled={emailBusy} onChange={(e) => toggleEmails(e.target.checked)} />
          <span>Email me about inquiries, approvals, payments and project updates.<br /><span className="text-xs text-muted">Security emails (password changes, email confirmation) are always sent.</span></span>
        </label>
      </section>
      <form onSubmit={changePw} className="card space-y-3 p-5">
        <h2 className="font-extrabold">Change password</h2>
        {pwErr && <Notice kind="error">{pwErr}</Notice>}
        <input className="input" type="password" aria-label="Current password" placeholder="Current password" autoComplete="current-password" required value={pw.old_password} onChange={(e) => setPw((s) => ({ ...s, old_password: e.target.value }))} />
        <input className="input" type="password" aria-label="New password" placeholder="New password" autoComplete="new-password" required value={pw.new_password} onChange={(e) => setPw((s) => ({ ...s, new_password: e.target.value }))} />
        <button className="btn btn-primary">Change password</button>
        <p className="text-xs text-muted">Other devices are signed out after a password change.</p>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------- admin moderation
function Moderation() {
  const { toast, version, ask } = useUI();
  const props = useAsync(api.pendingProperties, [version]);
  const provs = useAsync(api.unverifiedProviders, [version]);
  async function run(fn, ok) {
    try { await fn(); toast(ok); props.reload(); provs.reload(); } catch (e) { toast(e.fieldErrors?.reason || e.message); }
  }
  async function reject(p) {
    const reason = await ask({ title: `Reject “${p.title}”?`, body: "The owner sees this reason and can edit and resubmit.", label: "Reason for rejection", confirmLabel: "Reject listing", danger: true });
    if (reason) run(() => api.rejectProperty(p.id, reason), "Property rejected");
  }
  return (
    <div className="space-y-6">
      <section className="space-y-3"><h2 className="font-extrabold">Properties awaiting approval</h2>
        <Async state={props} empty={<Notice>Nothing pending.</Notice>}>
          {(xs) => <ul className="space-y-3">{xs.map((p) => (
            <Row key={p.id}>
              <Link to={detailHref("property", p.id)} className="font-bold hover:text-brand">{p.title}</Link>
              <span className="text-muted"> · {money(p.price)} · {p.location_label} · by {p.owner.name}</span>
              <div className="mt-2 flex gap-2">
                <button className="btn btn-primary" onClick={() => run(() => api.approveProperty(p.id), "Approved")}>Approve</button>
                <button className="btn border border-line" onClick={() => reject(p)}>Reject</button>
              </div>
            </Row>))}</ul>}
        </Async>
      </section>
      <section className="space-y-3"><h2 className="font-extrabold">Professionals awaiting verification</h2>
        <Async state={provs} empty={<Notice>Everyone is verified.</Notice>}>
          {(xs) => <ul className="space-y-3">{xs.map((p) => (
            <Row key={p.id}>
              <Link to={detailHref("professional", p.id)} className="font-bold hover:text-brand">{p.title}</Link>
              <span className="text-muted"> · {p.profession} · {p.experience_yrs} yrs</span>
              <div className="mt-2"><button className="btn btn-primary" onClick={() => run(() => api.verifyProvider(p.id, true), "Verified")}>Verify</button></div>
            </Row>))}</ul>}
        </Async>
      </section>
    </div>
  );
}

const TABS = [
  ["listings", "My listings"], ["inquiries", "Inquiries"], ["requests", "Service requests"], ["saved", "Saved"], ["account", "Account"],
];
const ADMIN_TABS = [
  ["overview", "Overview"], ["moderation", "Moderation"], ["users", "Users"], ["reviews", "Reviews"], ["categories", "Categories"],
  ["doc-categories", "Doc categories"], ["rates", "Cost rates"], ["stage-templates", "Stage templates"], ["products", "Products"], ["all-payments", "Payments"],
];
const VIEWS = {
  listings: Listings, inquiries: Inquiries, requests: Requests, saved: Saved, account: Account, moderation: Moderation,
  overview: OverviewPanel, users: UsersPanel, reviews: ReviewsPanel, categories: CategoriesPanel, "doc-categories": DocCategoriesPanel,
  rates: RatesPanel, "stage-templates": StageTemplatesPanel, products: ProductsPanel, "all-payments": PaymentsAdminPanel,
};

export default function DashboardPage() {
  const { tab = "listings" } = useParams();
  const { user, isAdmin } = useAuth();
  useSeo({ title: "Dashboard", path: "/dashboard", robots: "noindex, nofollow" });
  const tabs = isAdmin ? [...TABS, ...ADMIN_TABS] : TABS;
  if (!tabs.some(([k]) => k === tab)) return <Navigate to="/dashboard" replace />;
  const View = VIEWS[tab];
  return (
    <div className={`mx-auto ${isAdmin ? "max-w-6xl" : "max-w-4xl"} space-y-4 px-4 py-5`}>
      <h1 className="text-2xl font-extrabold">Hello, {user.first_name || user.email.split("@")[0]}</h1>
      <VerifyBanner />
      <nav aria-label="Dashboard" className="-mx-4 overflow-x-auto px-4">
        <ul className="flex gap-2">
          {tabs.map(([k, l]) => (
            <li key={k}><Link to={k === "listings" ? "/dashboard" : `/dashboard/${k}`} aria-current={k === tab ? "page" : undefined}
              className={`block whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-semibold ${k === tab ? "bg-brand text-white" : "bg-white hover:bg-brand-50"}`}>{l}</Link></li>
          ))}
        </ul>
      </nav>
      <View />
    </div>
  );
}
