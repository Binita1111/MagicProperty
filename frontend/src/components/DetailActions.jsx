import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { deleteReview, getReviews, sendInquiry, sendReview, sendServiceRequest } from "../lib/api";
import { timeAgo } from "../lib/meta";
import { useAsync } from "../lib/useAsync";
import { useAuth } from "./AuthProvider";
import { Notice, Stars } from "./bits";
import { useUI } from "./UIProvider";

function LoginPrompt({ what }) {
  const { pathname } = useLocation();
  return (
    <Notice>
      <Link to="/login" state={{ from: pathname }} className="font-semibold underline">Log in</Link> or{" "}
      <Link to="/register" className="font-semibold underline">sign up</Link> to {what}.
    </Notice>
  );
}

/** Buyer → seller message about a property (POST /inquiries/). */
export function InquiryForm({ property }) {
  const { user } = useAuth();
  const { toast } = useUI();
  const [message, setMessage] = useState("");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [err, setErr] = useState(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!user) return <LoginPrompt what="send an inquiry to the owner" />;
  if (sent) return <Notice kind="ok">Inquiry sent. The owner will reply — check your dashboard and notifications.</Notice>;

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try { await sendInquiry(property.id, message.trim(), phone.trim()); setSent(true); toast("Inquiry sent"); }
    catch (x) { setErr(x.fieldErrors.message || x.fieldErrors.property || x.fieldErrors.contact_phone || x.message); }
    finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      {err && <Notice kind="error">{err}</Notice>}
      <div><label htmlFor="inq-msg" className="label">Message</label>
        <textarea id="inq-msg" className="input" rows={3} required maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)}
          placeholder="Is it still available? When can I visit?" /></div>
      <div><label htmlFor="inq-phone" className="label">Your phone (optional)</label>
        <input id="inq-phone" className="input" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} /></div>
      <button disabled={busy} className="btn btn-primary disabled:opacity-60">{busy ? "Sending…" : "Send inquiry"}</button>
    </form>
  );
}

/** Customer → provider request for one service listing (POST /services/requests/). */
export function ServiceRequestForm({ service }) {
  const { user } = useAuth();
  const { toast } = useUI();
  const [message, setMessage] = useState("");
  const [district, setDistrict] = useState("");
  const [err, setErr] = useState(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!user) return <LoginPrompt what="request this service" />;
  if (sent) return <Notice kind="ok">Request sent. Track it in your dashboard.</Notice>;

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try { await sendServiceRequest(service.id, message.trim(), district.trim()); setSent(true); toast("Service request sent"); }
    catch (x) { setErr(x.fieldErrors.message || x.fieldErrors.listing || x.message); }
    finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      {err && <Notice kind="error">{err}</Notice>}
      <div><label htmlFor="req-msg" className="label">What do you need?</label>
        <textarea id="req-msg" className="input" rows={3} required value={message} onChange={(e) => setMessage(e.target.value)}
          placeholder="Describe the job, location and timing" /></div>
      <div><label htmlFor="req-d" className="label">District (optional)</label>
        <input id="req-d" className="input" value={district} onChange={(e) => setDistrict(e.target.value)} /></div>
      <button disabled={busy} className="btn btn-primary disabled:opacity-60">{busy ? "Sending…" : "Request service"}</button>
    </form>
  );
}

/** Reviews list + form. Eligibility rules (inquiry first / completed job) are enforced by the API and shown as its message. */
export function Reviews({ target, ownerId }) {
  const { user } = useAuth();
  const { toast } = useUI();
  const key = Object.entries(target)[0].join(":");
  const list = useAsync(() => getReviews(target), [key]);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try { await sendReview(target, Number(rating), comment.trim()); setComment(""); toast("Review posted"); list.reload(); }
    catch (x) { setErr(x.fieldErrors.rating || x.fieldErrors.comment || x.message); }
    finally { setBusy(false); }
  }
  async function remove(id) {
    try { await deleteReview(id); list.reload(); } catch (x) { toast(x.message); }
  }

  const reviews = list.data ?? [];
  return (
    <section className="card p-5" aria-labelledby="reviews-h">
      <h2 id="reviews-h" className="font-extrabold">Reviews</h2>
      {list.loading && !list.data ? <p className="mt-2 text-sm text-muted">Loading…</p> : reviews.length === 0 ? (
        <p className="mt-2 text-sm text-muted">No reviews yet.</p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {reviews.map((r) => (
            <li key={r.id} className="py-3 text-sm">
              <p className="flex flex-wrap items-center gap-2"><Stars value={r.rating} /> <b>{r.author_name}</b>
                <span className="text-xs text-muted">{timeAgo(r.created_at)}</span>
                {r.is_hidden && <span className="text-xs font-semibold text-warn">hidden by moderator</span>}
                {user?.id === r.author && <button onClick={() => remove(r.id)} className="ml-auto cursor-pointer text-xs text-muted hover:text-red-700">Delete</button>}
              </p>
              {r.comment && <p className="mt-1">{r.comment}</p>}
            </li>
          ))}
        </ul>
      )}
      {user && user.id !== ownerId && (
        <form onSubmit={submit} className="mt-4 space-y-3 border-t border-line pt-4">
          <h3 className="text-sm font-bold">Write a review</h3>
          {err && <Notice kind="error">{err}</Notice>}
          <div className="flex items-center gap-3">
            <label htmlFor="rv-r" className="label !mb-0">Rating</label>
            <select id="rv-r" className="input !w-24" value={rating} onChange={(e) => setRating(e.target.value)}>
              {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} ★</option>)}
            </select>
          </div>
          <textarea className="input" rows={2} aria-label="Comment" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Share your experience (optional)" />
          <button disabled={busy} className="btn btn-primary disabled:opacity-60">{busy ? "Posting…" : "Post review"}</button>
        </form>
      )}
    </section>
  );
}
