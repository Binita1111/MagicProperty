
import { useMemo } from "react";
import {
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";

import { getCounts, getFeed } from "../lib/api";
import { TYPE_META, isFeedType } from "../lib/meta";
import { useAsync } from "../lib/useAsync";
import { useSeo } from "../lib/seo";

import AtAGlance from "../components/AtAGlance";
import Composer from "../components/Composer";
import Feed from "../components/Feed";
import FilterBar, { filtersFromParams } from "../components/FilterBar";
import TypeTabs from "../components/TypeTabs";

import { SkeletonCard } from "../components/bits";
import { useUI } from "../components/UIProvider";
import { useAuth } from "../components/AuthProvider";

import NotFound from "./NotFound";

const DESCRIPTIONS = {
  all: "Find property for sale, construction and home services, and verified professionals across Kathmandu, Lalitpur and Bhaktapur.",
  property:
    "Land, houses, apartments and commercial property for sale in Kathmandu, Lalitpur and Bhaktapur.",
  service:
    "Construction, legal, valuation, brokerage, repair and maintenance services with transparent prices in NPR.",
  professional:
    "Engineers, architects, masons, brokers, valuators and lawyers — ratings, experience and verification.",
};

export default function FeedPage({ embedded = false }) {
  const { type: rawType } = useParams();

  const type = embedded ? null : rawType ?? null;

  if (type !== null && !isFeedType(type)) {
    return <NotFound />;
  }

  return <FeedView type={type} embedded={embedded} />;
}

function FeedView({ type, embedded }) {
  const [params, setParams] = useSearchParams();

  const { version, toast, openCreate } = useUI();

  const {
    user,
    canPostProperty,
    canPostService,
  } = useAuth();

  const navigate = useNavigate();
  const location = useLocation();

  const isBuyer = user?.role === "buyer";
  const isSeller = user?.role === "seller";
  const isProfessional = user?.role === "provider";
  const isAdmin = user?.role === "admin";

  // Role-specific marketplace categories.
  const allowedTypes = useMemo(() => {
    if (isSeller) return ["property"];

    if (isProfessional) return ["service", "professional"];

    return ["property", "service", "professional"];
  }, [isSeller, isProfessional]);

  const queryType = params.get("type");

  let activeType = embedded
    ? isFeedType(queryType)
      ? queryType
      : null
    : type;

  // Restrict the selected category for logged-in accounts.
  if (user && activeType && !allowedTypes.includes(activeType)) {
    activeType = allowedTypes[0];
  }

  // A seller should always see properties.
  if (isSeller && !activeType) {
    activeType = "property";
  }

  // A professional should start with services.
  if (isProfessional && !activeType) {
    activeType = "service";
  }

  const q = (params.get("q") ?? "").trim();

  const filters = useMemo(
    () => filtersFromParams(activeType, params),
    [activeType, params],
  );

  const filterKey = JSON.stringify(filters);

  const key = `${activeType ?? "all"}|${q}|${filterKey}|${version}`;

  useSeo({
    title: activeType
      ? `${TYPE_META[activeType].plural} in Kathmandu Valley`
      : undefined,

    description: DESCRIPTIONS[activeType ?? "all"],

    path: activeType && !embedded ? `/${activeType}` : "/",

    robots: q || filterKey !== "{}" ? "noindex, follow" : undefined,
  });

  const feed = useAsync(
    () =>
      getFeed({
        type: activeType,
        q,
        page: 1,
        filters,
      }).then((result) => ({
        ...result,
        key,
      })),
    [key],
  );

  const counts = useAsync(
    () => getCounts(q),
    [q, version],
  );

  const page = feed.data?.key === key ? feed.data : null;

  const heading = activeType
    ? TYPE_META[activeType].plural
    : "Everything real estate";

  function startBuying() {
    if (!user) {
      navigate("/login", {
        state: {
          from: location.pathname + location.search,
        },
      });

      return;
    }

    navigate("/property");
  }

  function startSelling() {
    if (!user) {
      navigate("/register", {
        state: {
          role: "seller",
          from: "/dashboard",
        },
      });

      return;
    }

    if (canPostProperty) {
      openCreate("property");
      return;
    }

    toast("Property listing creation is available to seller accounts.");
  }

  function selectType(nextType) {
    // Prevent access to categories outside the account's role.
    if (user && nextType && !allowedTypes.includes(nextType)) {
      return;
    }

    if (!embedded) {
      const search = q
        ? `?q=${encodeURIComponent(q)}`
        : "";

      navigate(
        `${nextType ? `/${nextType}` : "/"}${search}`,
      );

      return;
    }

    setParams((current) => {
      const next = new URLSearchParams(current);

      if (nextType) {
        next.set("type", nextType);
      } else {
        next.delete("type");
      }

      return next;
    });
  }

  function searchFeed(value) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      const searchValue = value.trim();

      if (searchValue) {
        next.set("q", searchValue);
      } else {
        next.delete("q");
      }

      return next;
    });
  }

  function applyFilters(nextFilters) {
    const next = new URLSearchParams();

    if (q) {
      next.set("q", q);
    }

    if (activeType) {
      next.set("type", activeType);
    }

    Object.entries(nextFilters).forEach(([filterName, value]) => {
      if (value) {
        next.set(filterName, value);
      }
    });

    setParams(next);
  }

  return (
    <section
      id={embedded ? "explore" : undefined}
      className={embedded ? "scroll-mt-24" : ""}
    >
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-start gap-6 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_250px] lg:gap-7 lg:px-6">

        <main className="min-w-0 space-y-5">

          <h1 className="sr-only">
            {heading} in Kathmandu Valley — MagicProperty
          </h1>

          {/* Buy / sell introduction for visitors and buyers only */}
          {!embedded && (!user || isBuyer) && (
            <section
              className="flex flex-col gap-5 border-b border-[#e3e9e3] pb-6 sm:flex-row sm:items-center sm:justify-between"
              aria-label="Buy or sell property"
            >
              <div>
                <span className="text-xs font-bold uppercase tracking-[0.16em] text-[#315c3b]">
                  Your next property move
                </span>

                <h2 className="mt-2 text-3xl font-bold text-[#26382c]">
                  Ready to buy or sell?
                </h2>

                <p className="mt-2 max-w-xl text-sm leading-6 text-muted">
                  Browse property opportunities or publish your property
                  and connect with interested people.
                </p>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  className="mp-button mp-button-green"
                  onClick={startBuying}
                >
                  I want to buy <span>→</span>
                </button>

                <button
                  type="button"
                  className="mp-button mp-button-outline"
                  onClick={startSelling}
                >
                  I want to sell <span>↗</span>
                </button>
              </div>
            </section>
          )}

          {/* Role-specific categories */}
          <TypeTabs
            active={activeType}
            counts={counts.data}
            q={q}
            onSelect={selectType}
            onSearch={searchFeed}
            allowedTypes={user ? allowedTypes : undefined}
          />

          {/* Existing composer */}
          <Composer />

          {/* Filters */}
          {activeType && (
            <FilterBar
              type={activeType}
              filters={filters}
              onApply={applyFilters}
            />
          )}

          {q && page && (
            <p className="px-1 text-sm text-muted">
              <span className="font-semibold text-ink">
                {page.count}
              </span>{" "}
              result{page.count === 1 ? "" : "s"} for “{q}”
              {activeType
                ? ` in ${TYPE_META[activeType].plural}`
                : ""}
            </p>
          )}

          {feed.error && !feed.loading && !page && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700"
            >
              {feed.error}

              <button
                type="button"
                onClick={feed.reload}
                className="ml-2 font-semibold underline"
              >
                Retry
              </button>
            </div>
          )}

          {page ? (
            <Feed
              key={key}
              initial={page}
              type={activeType}
              q={q}
              filters={filters}
            />
          ) : (
            !(feed.error && !feed.loading) && (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <SkeletonCard />
                <SkeletonCard />
              </div>
            )
          )}
        </main>

        <aside className="hidden lg:sticky lg:top-24 lg:block lg:h-fit">
          <AtAGlance totals={counts.data} />
        </aside>

      </div>
    </section>
  );
}
