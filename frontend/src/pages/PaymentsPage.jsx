import { useState } from "react";
import { Link } from "react-router-dom";
import * as api from "../lib/api";
import { money, timeAgo } from "../lib/meta";
import { useAsync } from "../lib/useAsync";
import { useAuth } from "../components/AuthProvider";
import ToolShell from "../components/ToolsNav";
import { Async, Empty, Field, Modal, Notice, StatusPill } from "../components/bits";
import { useUI } from "../components/UIProvider";

const STATUS_HELP = {
  pending: "Waiting for the payment provider to confirm. Nothing has been charged as far as MagicProperty knows.",
  succeeded: "Confirmed by the payment provider.",
  failed: "The payment did not go through.",
  cancelled: "You cancelled this payment.",
};

/** A checkout link is only followed when it is a genuine https URL that is not the sandbox placeholder. */
const realCheckout = (url) => /^https:\/\//i.test(url || "") && !/\.invalid(\/|$)/i.test(url);

/**
 * Sends the browser to the gateway exactly as the server instructed: eSewa needs a signed POST form, Khalti a GET redirect.
 * Only https URLs are followed. Returns false when there is nothing to redirect to (the built-in sandbox).
 */
export function goToGateway(checkout) {
  if (!checkout || !realCheckout(checkout.url)) return false;
  if (checkout.method === "POST") {
    const form = document.createElement("form");
    form.method = "POST";
    form.action = checkout.url;
    for (const [name, value] of Object.entries(checkout.fields ?? {})) {
      const input = document.createElement("input");
      input.type = "hidden"; input.name = name; input.value = String(value);
      form.appendChild(input);
    }
    document.body.appendChild(form);
    form.submit();
  } else {
    window.location.assign(checkout.url);
  }
  return true;
}

function PayModal({ product, onClose, onCreated }) {
  const { provider } = useAuth();
  const { toast } = useUI();
  const needsProperty = product.purpose === "featured_property";
  const needsProvider = product.purpose === "premium_provider";
  const props = useAsync(() => (needsProperty ? api.myProperties() : Promise.resolve([])), [needsProperty]);
  const [propertyId, setPropertyId] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [dup, setDup] = useState(null); // an identical unfinished payment already exists
  const methods = useAsync(api.listPaymentProviders, []);
  const [method, setMethod] = useState("");
  const options = methods.data ?? [];
  const chosen = method || options[0]?.code || "";

  async function pay() {
    setErr(null);
    if (needsProperty && !propertyId) { setErr("Choose which property this payment is for"); return; }
    if (needsProvider && !provider) { setErr("You need a professional profile to buy this product"); return; }
    if (!chosen) { setErr("No payment method is available right now."); return; }
    setBusy(true);
    setDup(null);
    try {
      const related = needsProperty ? { related_type: "property", related_id: Number(propertyId) }
        : needsProvider ? { related_type: "provider", related_id: Number(provider.id) } : undefined;
      const r = await api.createPayment(product.code, related, chosen);
      if (goToGateway(r.checkout)) { toast("Redirecting to the payment page…"); return; } // the browser leaves the site here
      toast("Payment created"); onCreated(r);
    } catch (x) {
      if (x.status === 409 && x.data?.payment) setDup(x.data.payment);
      setErr(x.fieldErrors?.non_field_errors || x.message);
    } finally { setBusy(false); }
  }

  return (
    <Modal title={`Buy: ${product.name}`} onClose={onClose}>
      <div className="space-y-3">
        <p className="text-sm text-muted">{product.description}</p>
        <p className="text-2xl font-extrabold text-brand">{money(product.amount)}</p>
        <Notice>The price is set by the server from the product — it cannot be changed from this page.</Notice>
        {needsProperty && (
          <Field id="pay-prop" as="select" label="Property" value={propertyId} onChange={(e) => setPropertyId(e.target.value)}>
            <option value="">{props.loading ? "Loading your properties…" : "Select a property…"}</option>
            {(props.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </Field>
        )}
        {needsProvider && !provider && <Notice kind="error">This product is for professionals. Create your professional profile first.</Notice>}
        <fieldset className="space-y-1.5">
          <legend className="label">Pay with</legend>
          {methods.loading && !methods.data ? <p className="text-sm text-muted" role="status">Loading payment methods…</p>
            : options.length === 0 ? <Notice kind="error">No payment method is configured yet. An administrator must enable eSewa or Khalti.</Notice>
            : options.map((m) => (
              <label key={m.code} className="flex cursor-pointer items-center gap-2 rounded-lg border border-line p-2.5 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-50">
                <input type="radio" name="pay-method" value={m.code} checked={chosen === m.code} onChange={() => setMethod(m.code)} />
                <span className="font-semibold">{m.name}</span>
                {m.mode === "sandbox" && <span className="text-xs text-muted">test mode</span>}
              </label>
            ))}
        </fieldset>
        {err && <Notice kind="error">{err}</Notice>}
        {dup && <button className="btn border border-line" onClick={() => onCreated({ payment: dup, checkout_url: null, checkout: null })}>View that payment</button>}
        <div className="flex justify-end gap-2">
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary disabled:opacity-60" disabled={busy || !chosen} onClick={pay}>{busy ? "Contacting gateway…" : chosen && chosen !== "sandbox" ? `Pay with ${options.find((m) => m.code === chosen)?.name}` : "Start sandbox payment"}</button>
        </div>
      </div>
    </Modal>
  );
}

export default function PaymentsPage() {
  const { toast, confirm } = useUI();
  const products = useAsync(api.listPaymentProducts, []);
  const history = useAsync(() => api.listPayments(), []);
  const [buying, setBuying] = useState(null);
  const [created, setCreated] = useState(null);
  const [busyId, setBusyId] = useState(null);

  async function check(p) {
    setBusyId(p.id);
    try {
      const r = await api.verifyPayment(p.id);
      toast(r.status === p.status ? `Still ${r.status}` : `Payment is now ${r.status}`);
      history.reload();
      if (created?.payment.id === p.id) setCreated({ ...created, payment: r });
    } catch (x) { toast(x.message); } finally { setBusyId(null); }
  }
  async function cancel(p) {
    if (!(await confirm({ title: "Cancel this payment?", body: `Reference ${p.reference}`, confirmLabel: "Cancel payment", danger: true }))) return;
    try { await api.cancelPayment(p.id); toast("Payment cancelled"); history.reload(); if (created?.payment.id === p.id) setCreated(null); }
    catch (x) { toast(x.message); }
  }

  return (
    <ToolShell title="Payments" subtitle="Optional paid products, paid with eSewa or Khalti. A payment is only marked successful after the gateway confirms it to our server." path="/payments">
      <Notice>
        Payments are confirmed by the server directly with eSewa or Khalti — never by this page. A payment shows <em>pending</em> until the gateway confirms it.
        In test mode no real money moves.
      </Notice>

      {created && (
        <section className="card space-y-2 border-brand p-4" aria-label="New payment" data-testid="created-payment">
          <p className="font-bold">Payment {created.payment.reference} created <StatusPill status={created.payment.status} /></p>
          <p className="text-sm text-muted">{STATUS_HELP[created.payment.status]}</p>
          {realCheckout(created.checkout_url) && created.payment.status === "pending" && <button className="btn btn-primary" onClick={() => goToGateway(created.checkout)}>Continue to payment</button>}
          <button className="btn border border-line" disabled={busyId === created.payment.id} onClick={() => check(created.payment)}>Check status</button>
        </section>
      )}

      <section aria-label="Products" className="space-y-3">
        <h2 className="font-extrabold">Available products</h2>
        <Async state={products} skeletons={2} empty={<Empty icon="💳" title="No products available">There is nothing to buy right now.</Empty>}>
          {(xs) => (
            <ul className="grid gap-4 sm:grid-cols-2">
              {xs.filter((p) => p.is_active !== false).map((p) => (
                <li key={p.id} className="card flex flex-col gap-2 p-4" data-testid="product">
                  <h3 className="font-extrabold">{p.name}</h3>
                  <p className="flex-1 text-sm text-muted">{p.description}</p>
                  <p className="text-xl font-extrabold text-brand">{money(p.amount)}</p>
                  <button className="btn btn-primary" onClick={() => setBuying(p)}>Buy</button>
                </li>
              ))}
            </ul>
          )}
        </Async>
      </section>

      <section aria-label="Payment history" className="space-y-3">
        <h2 className="font-extrabold">Payment history</h2>
        <Async state={history} empty={<Empty icon="🧾" title="No payments yet">Your payments will appear here.</Empty>}>
          {(xs) => (
            <ul className="space-y-2">
              {xs.map((p) => (
                <li key={p.id} className="card space-y-1 p-3 text-sm" data-testid="payment-row">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-bold">{p.product_name} · {money(p.amount, p.currency)}</p>
                    <StatusPill status={p.status} />
                  </div>
                  <p className="text-xs text-muted">Ref {p.reference.slice(0, 12)}… · {p.provider}{p.transaction_id ? ` · Txn ${p.transaction_id}` : ""} · {timeAgo(p.created_at)}</p>
                  {p.status === "succeeded" && <Link to={`/payments/${p.id}/receipt`} className="inline-block text-xs font-semibold text-brand underline">View receipt</Link>}
                  <p className="text-xs text-muted">{STATUS_HELP[p.status]}{p.failure_reason ? ` (${p.failure_reason})` : ""}</p>
                  {p.status === "pending" && (
                    <div className="flex gap-2 pt-1">
                      <button className="btn border border-line disabled:opacity-60" disabled={busyId === p.id} onClick={() => check(p)}>{busyId === p.id ? "Checking…" : "Check status"}</button>
                      <button className="btn border border-line text-red-700" onClick={() => cancel(p)}>Cancel</button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Async>
      </section>

      {buying && <PayModal product={buying} onClose={() => setBuying(null)} onCreated={(r) => { setBuying(null); setCreated(r); history.reload(); }} />}
    </ToolShell>
  );
}
