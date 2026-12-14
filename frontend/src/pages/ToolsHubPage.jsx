
import { Link } from "react-router-dom";
import { useAuth } from "../components/AuthProvider";
import ToolShell, { TOOLS } from "../components/ToolsNav";

export default function ToolsHubPage() {
  const { user } = useAuth();

  return (
    <ToolShell
      title="Toolkit"
      subtitle="Tools to help you find, plan and manage your property journey."
      path="/tools"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-0 border-t border-line">
        {TOOLS.map((tool, index) => (
          <Link
            key={tool.path}
            to={tool.path}
            className="group flex flex-col justify-between min-h-[155px] p-5 border-b border-r border-line hover:bg-brand-50/50 transition-colors"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted">
                  {String(index + 1).padStart(2, "0")}
                </span>

                <span className="text-brand text-lg transition-transform group-hover:translate-x-1">
                  →
                </span>
              </div>

              <h2 className="mt-5 text-base font-semibold text-ink">
                {tool.label}
              </h2>

              <p className="mt-2 text-sm text-muted leading-relaxed">
                {tool.blurb}
              </p>
            </div>

            {!user && !tool.public && (
              <p className="mt-3 text-xs text-warn">
                Login required
              </p>
            )}
          </Link>
        ))}
      </div>
    </ToolShell>
  );
}
