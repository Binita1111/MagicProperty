import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import * as api from "../lib/api";
import { useAuth } from "../components/AuthProvider";
import { useSeo } from "../lib/seo";

/** Landing page for the link in the confirmation email. Works whether or not the visitor is logged in. */
export default function VerifyEmailPage() {
  useSeo({ title: "Confirm your email", path: "/verify-email", robots: "noindex, nofollow" });
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const { user, refreshUser } = useAuth();
  const [state, setState] = useState(token ? "working" : "missing"); // working | done | failed | missing
  const [message, setMessage] = useState("");
  const ran = useRef(false); // React StrictMode runs effects twice in development

  useEffect(() => {
    if (!token || ran.current) return;
    ran.current = true;
    api.verifyEmail(token)
      .then(async (r) => { setState("done"); setMessage(r.detail); if (user) await refreshUser(); })
      .catch((e) => { setState("failed"); setMessage(e.message); });
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  const body = {
    working: { icon: "⏳", title: "Confirming your email…", text: "One moment." },
    done: { icon: "✅", title: "Email confirmed", text: message || "Thank you. Your email address is confirmed." },
    failed: { icon: "⚠️", title: "We could not confirm your email", text: message || "This link is invalid or has expired." },
    missing: { icon: "⚠️", title: "This link is incomplete", text: "Open the confirmation link from your email again." },
  }[state];

  return (
    <main className="mx-auto flex min-h-[60vh] max-w-md items-center px-4 py-12">
      <section className="card w-full space-y-3 p-8 text-center" aria-live="polite" data-testid="verify-email">
        <p className="text-5xl" aria-hidden="true">{body.icon}</p>
        <h1 className="text-xl font-extrabold">{body.title}</h1>
        <p className="text-sm text-muted">{body.text}</p>
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          {state === "failed" && user && <Link to="/dashboard/account" className="btn btn-primary">Request a new link</Link>}
          {state === "failed" && !user && <Link to="/login" state={{ from: "/dashboard/account" }} className="btn btn-primary">Log in to request a new link</Link>}
          <Link to={user ? "/dashboard" : "/"} className="btn border border-line">{user ? "Go to my dashboard" : "Go to the home page"}</Link>
        </div>
      </section>
    </main>
  );
}
