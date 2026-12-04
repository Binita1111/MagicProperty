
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
        className="text-xs font-extrabold uppercase tracking-[0.12em] text-muted"
      >
        At a glance
      </h2>

      <ul className="mt-2 divide-y divide-line">
        {FEED_TYPES.map((type) => (
          <li key={type}>
            <Link
              to={`/${type}`}
              className="flex items-center justify-between gap-2 py-2 text-sm text-ink transition hover:text-brand"
            >
              <span className="min-w-0 truncate">
                <span aria-hidden="true" className="mr-1.5">
                  {TYPE_META[type].emoji}
                </span>
                {TYPE_META[type].plural}
              </span>

              <span className="text-sm font-bold tabular-nums">
                {totals?.[type] ?? "–"}
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <p className="mt-2 rounded-lg bg-brand-50 px-3 py-2 text-xs leading-5 text-brand">
        Explore properties, services and professionals in one place.
      </p>
    </aside>
  );
}
