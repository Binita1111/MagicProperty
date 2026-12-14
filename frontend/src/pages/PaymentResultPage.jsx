import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import * as api from "../lib/api";
import { money } from "../lib/meta";
import { useAsync } from "../lib/useAsync";
import ToolShell from "../components/ToolsNav";
import { Async, Notice, StatusPill } from "../components/bits";

const COPY = {
  succeeded: { icon: "✅", title: "Payment confirmed", body: "The payment gateway confirmed your payment to our server. Thank you." },
  failed: { icon: "❌", title: "Payment was not completed", body: "The gateway reported that this payment did not go through. You have not been charged for it." },
  cancelled: { icon: "⛔", title: "Payment cancelled", body: "This payment was cancelled." },
  pending: { icon: "⏳", title: "Waiting for confirmation", body: "We have not received a final answer from the gateway yet. If you completed the payment, it can take a minute. Nothing is marked as paid until the gateway confirms it." },
};

/** Where the gateway sends the customer back to. The status shown here always comes from the server. */
export default function PaymentResultPage() {
  const { reference } = useParams();
  const state = useAsync(() => api.getPaymentByReference(reference), [reference]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null);
  const tries = useRef(0);
  const p = state.data;

  async function recheck() {
    setBusy(true); setNote(null);
    try { await api.verifyPayment(p.id); state.reload(); }
    catch (e) { setNote(e.message); }
    finally { setBusy(false); }
  }

  // The backend already asked the gateway when the customer arrived; if it is still pending, ask a couple more times.
  useEffect(() => {
    if (!p || p.status !== "pending" || tries.current >= 3) return;
    const t = setTimeout(() => { tries.current += 1; recheck(); }, 3000 * (tries.current + 1));
    return () => clearTimeout(t);
  }, [p]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <ToolShell title="Payment result" path={`/payments/result/${reference}`}>
      <Async state={state} isEmpty={(d) => !d}>
        {(pay) => {
          if (!pay) return null;
          const c = COPY[pay.status] ?? COPY.pending;
          return (
            <section className="card space-y-3 p-6 text-center" aria-live="polite" data-testid="payment-result">
              <p className="text-5xl" aria-hidden="true">{c.icon}</p>
              <h2 className="text-xl font-extrabold">{c.title}</h2>
              <p className="mx-auto max-w-md text-sm text-muted">{c.body}{pay.failure_reason ? ` (${pay.failure_reason})` : ""}</p>
              <p className="text-sm"><strong>{pay.product_name}</strong> · {money(pay.amount, pay.currency)} · <StatusPill status={pay.status} /></p>
              {pay.transaction_id && <p className="text-xs text-muted">Transaction ID: <span className="font-mono">{pay.transaction_id}</span></p>}
              {note && <Notice kind="error">{note}</Notice>}
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                {pay.status === "succeeded" && <Link to={`/payments/${pay.id}/receipt`} className="btn btn-primary">View receipt</Link>}
                {pay.status === "pending" && <button className="btn btn-primary disabled:opacity-60" disabled={busy} onClick={recheck}>{busy ? "Checking…" : "Check again"}</button>}
                <Link to="/payments" className="btn border border-line">Back to payments</Link>
              </div>
            </section>
          );
        }}
      </Async>
      {state.data === null && !state.loading && <Notice kind="error">We could not find that payment on your account. <Link to="/payments" className="underline">Go to your payments</Link></Notice>}
    </ToolShell>
  );
}
