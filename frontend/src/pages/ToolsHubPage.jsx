import { Link } from "react-router-dom";
import { useAuth } from "../components/AuthProvider";
import ToolShell, { TOOLS } from "../components/ToolsNav";

export default function ToolsHubPage() {
  const { user } = useAuth();
  return (
    <ToolShell title="Toolkit" subtitle="Everything you need beyond browsing listings — from finding the right match to managing a build." path="/tools">
      <ul className="grid gap-4 sm:grid-cols-2">
        {TOOLS.map((t) => (
          <li key={t.path}>
            <Link to={t.path} className="card block h-full p-5 transition hover:-translate-y-0.5 hover:shadow-lg">
              <span className="text-3xl" aria-hidden="true">{t.icon}</span>
              <h2 className="mt-2 font-extrabold">{t.label}</h2>
              <p className="mt-1 text-sm text-muted">{t.blurb}</p>
              {!user && !t.public && <p className="mt-2 text-xs font-semibold text-warn">Log in required</p>}
            </Link>
          </li>
        ))}
      </ul>
    </ToolShell>
  );
}
