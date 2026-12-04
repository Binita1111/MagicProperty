
import { Link } from "react-router-dom";
import { FEED_TYPES } from "../lib/types";
import { TYPE_META } from "../lib/meta";

export default function AtAGlance({ totals }) {
  return (
    <aside
      className="rounded-xl border border-[#e0e8de] bg-white p-3 shadow-sm"
      aria-labelledby="glance"
    >
      <h2
        id="glance"
        className="text-xs font-bold uppercase tracking-[0.12em] text-muted"
      >
        At a glance
      </h2>

      <ul className="mt-3 space-y-1">
        {FEED_TYPES.map((type) => (
          <li key={type}>
            <Link
              to={`/${type}`}
              className="flex items-center justify-between gap-2 rounded-lg px-2 py-2 text-sm text-ink transition hover:bg-brand-50 hover:text-brand"
            >
              <span className="flex min-w-0 items-center gap-2">
                <span aria-hidden="true">
                  {TYPE_META[type].emoji}
                </span>

                <span className="truncate">
                  {TYPE_META[type].plural}
                </span>
              </span>

              <span className="font-semibold tabular-nums">
                {totals?.[type] ?? "–"}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </aside>
  );
}
