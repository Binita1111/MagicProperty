
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FEED_TYPES } from "../lib/types";
import { TYPE_META } from "../lib/meta";

export default function TypeTabs({
  active,
  counts,
  q,
  onSelect,
  onSearch,
  allowedTypes,
}) {
  const [search, setSearch] = useState(q || "");

  useEffect(() => {
    setSearch(q || "");
  }, [q]);

  const visibleTypes = Array.isArray(allowedTypes)
    ? FEED_TYPES.filter((type) => allowedTypes.includes(type))
    : FEED_TYPES;

  const showAll = !Array.isArray(allowedTypes) ||
    visibleTypes.length > 1 ||
    visibleTypes.length === FEED_TYPES.length;

  const tabs = [
    ...(showAll
      ? [{ key: null, label: "All", count: counts?.all }]
      : []),
    ...visibleTypes.map((type) => ({
      key: type,
      label: TYPE_META[type].plural,
      count: counts?.[type],
    })),
  ];

  function submitSearch(event) {
    event.preventDefault();
    onSearch?.(search);
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-[#e3e9e3] bg-white p-2 shadow-sm xl:flex-row xl:items-center xl:justify-between">
      <nav
        aria-label="Explore marketplace categories"
        className="min-w-0 overflow-x-auto"
      >
        <ul className="flex w-max min-w-full items-center gap-1">
          {tabs.map((tab) => {
            const selected = tab.key === active;

            const className = `flex shrink-0 items-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold transition ${
              selected
                ? "bg-[#e8f1e7] text-[#315c3b]"
                : "text-[#64746a] hover:bg-[#f4f7f2] hover:text-[#315c3b]"
            }`;

            const content = (
              <>
                <span>{tab.label}</span>
                <span
                  className={`text-xs ${
                    selected ? "text-[#52785a]" : "text-[#9aa69b]"
                  }`}
                >
                  {tab.count ?? "–"}
                </span>
              </>
            );

            return (
              <li key={tab.key ?? "all"}>
                {onSelect ? (
                  <button
                    type="button"
                    onClick={() => onSelect(tab.key)}
                    aria-pressed={selected}
                    className={className}
                  >
                    {content}
                  </button>
                ) : (
                  <Link
                    to={`${tab.key ? `/${tab.key}` : "/"}${
                      q ? `?q=${encodeURIComponent(q)}` : ""
                    }`}
                    aria-current={selected ? "page" : undefined}
                    className={className}
                  >
                    {content}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </nav>

      <form
        role="search"
        onSubmit={submitSearch}
        className="flex h-11 w-full shrink-0 items-center gap-2 rounded-lg border border-[#e4e9e4] bg-[#fafbf9] px-3 transition focus-within:border-[#8cae91] xl:w-[260px]"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className="h-4 w-4 shrink-0 text-[#819087]"
          aria-hidden="true"
        >
          <circle cx="10.8" cy="10.8" r="6.8" />
          <path d="m16 16 4.5 4.5" />
        </svg>

        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search listings..."
          aria-label="Search marketplace listings"
          className="min-w-0 flex-1 bg-transparent text-sm text-[#34483b] outline-none placeholder:text-[#9aa69b]"
        />

        <button
          type="submit"
          className="shrink-0 text-xs font-semibold text-[#315c3b] hover:text-[#1e4629]"
        >
          Search
        </button>
      </form>
    </div>
  );
}
