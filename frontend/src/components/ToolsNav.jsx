
import { useState } from "react";
import { NavLink } from "react-router-dom";
import { useSeo } from "../lib/seo";

export const TOOLS = [
  { path: "/recommendations", label: "Recommendations", icon: "✨", blurb: "Properties and professionals ranked for you, with the reasons why.", public: true },
  { path: "/assistant", label: "AI Assistant", icon: "💬", blurb: "Ask about listings, providers and the construction process." },
  { path: "/documents", label: "Documents", icon: "📄", blurb: "Store property documents securely, share them, and download contract templates." },
  { path: "/estimator", label: "Cost Estimator", icon: "🧮", blurb: "Indicative construction cost with a transparent breakdown and sources." },
  { path: "/projects", label: "Projects", icon: "🏗️", blurb: "Plan construction stage by stage, assign tasks and track progress." },
  { path: "/payments", label: "Payments", icon: "💳", blurb: "Optional paid products, payment status and your payment history." },
];

const navigation = [
  { path: "/tools", label: "All tools", icon: "all", end: true },
  { path: "/recommendations", label: "Recommendations", icon: "recommendations" },
  { path: "/assistant", label: "AI Assistant", icon: "assistant" },
  { path: "/documents", label: "Documents", icon: "documents" },
  { path: "/estimator", label: "Cost Estimator", icon: "estimator" },
  { path: "/projects", label: "Projects", icon: "projects" },
  { path: "/payments", label: "Payments", icon: "payments" },
];

const iconPaths = {
  all: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
  recommendations: <><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-2-5.8L4 11l6-2.2L12 3Z"/><path d="m19 14 1 2.5 2 1-2 1-1 2.5-1-2.5-2-1 2-1 1-2.5Z"/></>,
  assistant: <><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7A8.5 8.5 0 0 1 12.5 3h.5a8.5 8.5 0 0 1 8 8v.5Z"/></>,
  documents: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h8"/></>,
  estimator: <><rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8v4H8zM8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01"/></>,
  projects: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 5V3h8v2M3 11h18M10 11v2h4v-2"/></>,
  payments: <><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/></>,
};

function ToolIcon({ name }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="19"
      height="19"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      {iconPaths[name]}
    </svg>
  );
}

export default function ToolShell({
  title,
  subtitle,
  actions,
  children,
  path,
}) {
  const [sidebarOpen, setSidebarOpen] = useState(true);

  useSeo({ title, path, robots: "noindex, nofollow" });

  return (
    <div className="relative flex min-h-[calc(100vh-80px)] w-full">

      {/* Sidebar */}
      {sidebarOpen && (
        <aside className="w-[210px] shrink-0 bg-brand text-white min-h-[calc(100vh-80px)]">
          <div className="flex items-center justify-between px-5 pt-7 pb-5">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-widest text-white/60">
                MagicProperty
              </p>
              <h2 className="mt-1 text-lg font-semibold">
                Toolkit
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Hide sidebar"
              title="Hide sidebar"
              className="rounded-md p-2 text-white/80 hover:bg-white/10 hover:text-white"
            >
              <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M15 18l-6-6 6-6M20 12H4"/>
              </svg>
            </button>
          </div>

          <nav aria-label="Toolkit navigation">
            <ul className="space-y-1">
              {navigation.map((item) => (
                <li key={item.path}>
                  <NavLink
                    to={item.path}
                    end={item.end}
                    title={item.label}
                    className={({ isActive }) =>
                      `flex items-center gap-3 border-l-[3px] py-3 pl-5 pr-3 transition-colors ${
                        isActive
                          ? "border-white bg-[#f7f6ef] text-brand font-semibold"
                          : "border-transparent text-white/85 hover:bg-white/10 hover:text-white"
                      }`
                    }
                  >
                    <ToolIcon name={item.icon} />
                    <span className="text-[13px]">
                      {item.label}
                    </span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </aside>
      )}

      {/* Main Content */}
      <main className="min-w-0 flex-1 w-full px-5 py-6 sm:px-7 lg:px-9">

        {/* Show sidebar button */}
        {!sidebarOpen && (
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Show sidebar"
            title="Show Toolkit sidebar"
            className="mb-5 inline-flex items-center gap-2 rounded-md border border-line bg-white px-3 py-2 text-sm text-ink hover:bg-brand-50"
          >
            <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M4 6h16M4 12h16M4 18h16"/>
            </svg>
            Toolkit menu
          </button>
        )}

        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-ink">
              {title}
            </h1>

            {subtitle && (
              <p className="mt-2 text-sm text-muted">
                {subtitle}
              </p>
            )}
          </div>

          {actions && (
            <div className="flex flex-wrap gap-2">
              {actions}
            </div>
          )}
        </div>

        {children}
      </main>
    </div>
  );
}
