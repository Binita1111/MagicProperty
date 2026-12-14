import { Link } from "react-router-dom";
import * as api from "../lib/api";
import { timeAgo } from "../lib/meta";
import { useAsync } from "../lib/useAsync";
import { useSeo } from "../lib/seo";
import { useAuth } from "../components/AuthProvider";
import { Empty, Notice, SkeletonCard } from "../components/bits";

function target(n) {
  switch (n.related_type) {
    case "property": return `/property/${n.related_id}`;
    case "provider": return `/professional/${n.related_id}`;
    case "inquiry": return "/dashboard/inquiries";
    case "service_request": return "/dashboard/requests";
    case "document": return "/documents";
    case "moderation": return "/dashboard/moderation"; // administrator alerts: new/edited listings, new professionals
    case "project": return `/projects/${n.related_id}`;
    case "payment": return "/payments";
    default: return null;
  }
}

export default function NotificationsPage() {
  const { refreshUnread } = useAuth();
  const state = useAsync(api.getNotifications, []);
  useSeo({ title: "Notifications", path: "/notifications", robots: "noindex, nofollow" });

  async function read(n) {
    if (n.is_read) return;
    state.setData((xs) => xs.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)));
    try { await api.markNotificationRead(n.id); refreshUnread(); } catch { state.reload(); }
  }
  async function readAll() {
    await api.markAllNotificationsRead().catch(() => {});
    state.reload(); refreshUnread();
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4 px-4 py-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold">Notifications</h1>
        <button onClick={readAll} className="btn btn-ghost">Mark all read</button>
      </div>
      {state.loading && !state.data ? <SkeletonCard /> : state.error && !state.data ? <Notice kind="error">{state.error}</Notice>
        : !state.data?.length ? <Empty icon="🔔" title="You’re all caught up">Inquiries, requests, approvals and reviews show up here.</Empty> : (
          <ul className="space-y-2">
            {state.data.map((n) => {
              const href = target(n);
              const body = (
                <>
                  <p className={`text-sm ${n.is_read ? "" : "font-bold"}`}>{n.title}</p>
                  {n.message && <p className="text-sm text-muted">{n.message}</p>}
                  <p className="mt-0.5 text-xs text-muted">{timeAgo(n.created_at)}</p>
                </>
              );
              return (
                <li key={n.id} className={`card flex items-start gap-3 p-3 ${n.is_read ? "" : "border-brand/40 bg-brand-50"}`}>
                  <span aria-hidden="true" className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.is_read ? "bg-transparent" : "bg-brand"}`} />
                  {href ? <Link to={href} onClick={() => read(n)} className="min-w-0 flex-1">{body}</Link> : <div className="min-w-0 flex-1" onClick={() => read(n)}>{body}</div>}
                </li>
              );
            })}
          </ul>
        )}
    </div>
  );
}
