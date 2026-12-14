import { Link, NavLink } from "react-router-dom";
import { useSeo } from "../lib/seo";

/** Every self-service module, in navigation order. Used by the Toolkit hub, the sub-navigation and the account menu. */
export const TOOLS = [
  { path: "/recommendations", label: "Recommendations", icon: "✨", blurb: "Properties and professionals ranked for you, with the reasons why.", public: true },
  { path: "/assistant", label: "AI Assistant", icon: "💬", blurb: "Ask about listings, providers and the construction process." },
  { path: "/documents", label: "Documents", icon: "📄", blurb: "Store property documents securely, share them, and download contract templates." },
  { path: "/estimator", label: "Cost Estimator", icon: "🧮", blurb: "Indicative construction cost with a transparent breakdown and sources." },
  { path: "/projects", label: "Projects", icon: "🏗️", blurb: "Plan construction stage by stage, assign tasks and track progress." },
  { path: "/payments", label: "Payments", icon: "💳", blurb: "Optional paid products, payment status and your payment history." },
];

/**
 * Page frame for the toolkit modules: consistent heading + a scrollable tab bar so every module is one tap away.
 */
export default function ToolShell({ title, subtitle, actions, children, path, wide = false }) {
  useSeo({ title, path, robots: "noindex, nofollow" });
  return (
    <div className={`mx-auto ${wide ? "max-w-6xl" : "max-w-4xl"} space-y-4 px-4 py-5`}>
      <nav aria-label="Toolkit" className="-mx-4 overflow-x-auto px-4">
        <ul className="flex gap-2">
          <li>
            <Link to="/tools" className="block whitespace-nowrap rounded-full bg-white px-3.5 py-2 text-sm font-semibold hover:bg-brand-50">All tools</Link>
          </li>
          {TOOLS.map((t) => (
            <li key={t.path}>
              <NavLink
                to={t.path}
                className={({ isActive }) =>
                  `block whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-semibold ${isActive ? "bg-brand text-white" : "bg-white hover:bg-brand-50"}`
                }
              >
                <span aria-hidden="true">{t.icon}</span> {t.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold">{title}</h1>
          {subtitle && <p className="mt-1 max-w-2xl text-sm text-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
}
