
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import * as api from "../lib/api";
import { detailHref, money } from "../lib/meta";
import { useAsync } from "../lib/useAsync";
import { useAuth } from "../components/AuthProvider";
import ToolShell from "../components/ToolsNav";
import {
  Async,
  Chip,
  Empty,
  Field,
  Notice,
  ProgressBar,
  Stars,
} from "../components/bits";
import { useLocations } from "../lib/useLocations";

const EMPTY = {
  category: "",
  district: "",
  municipality: "",
  min_price: "",
  max_price: "",
  bedrooms: "",
  min_area: "",
  features: "",
  min_experience: "",
};

function ScoreBadge({ score, max }) {
  return (
    <div className="w-full sm:w-36 shrink-0">
      <div className="flex items-center justify-between mb-1">
        <span className="text-xs text-muted">Match score</span>
        <span className="text-sm font-semibold text-brand">
          {score} pts
        </span>
      </div>
      <ProgressBar
        value={max > 0 ? (score / max) * 100 : 0}
        label="Score relative to the best match"
      />
    </div>
  );
}

function Why({ reasons }) {
  if (!reasons.length) return null;

  return (
    <div className="mt-3">
      <p className="text-xs font-medium text-muted mb-2">
        Match reasons
      </p>
      <ul className="flex flex-wrap gap-2">
        {reasons.map((reason) => (
          <li key={reason}>
            <Chip>{reason}</Chip>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PropertyResult({ r, max }) {
  const p = r.item;

  return (
    <li
      className="flex flex-col sm:flex-row gap-4 border-b border-line py-5"
      data-testid="rec-property"
    >
      {p.image_url ? (
        <img
          src={p.image_url}
          alt=""
          loading="lazy"
          className="h-36 w-full sm:w-44 shrink-0 object-cover rounded-sm"
        />
      ) : (
        <div className="h-36 w-full sm:w-44 shrink-0 bg-brand-50 flex items-center justify-center text-muted text-sm">
          No image
        </div>
      )}

      <div className="flex flex-1 min-w-0 flex-col sm:flex-row sm:justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">
            {p.property_type}
          </p>

          <Link
            to={detailHref("property", p.id)}
            className="block mt-1 text-base font-semibold text-ink hover:text-brand"
          >
            {p.title}
          </Link>

          <p className="mt-1 text-sm text-muted">
            {p.location_label}
          </p>

          <p className="mt-2 text-base font-bold text-brand">
            {money(p.price)}
          </p>

          {p.bedrooms > 0 && (
            <p className="mt-1 text-xs text-muted">
              {p.bedrooms} bed · {p.bathrooms} bath
            </p>
          )}

          <Why reasons={r.reasons} />
        </div>

        <ScoreBadge score={r.score} max={max} />
      </div>
    </li>
  );
}

function ProfessionalResult({ r, max }) {
  const p = r.item;

  return (
    <li
      className="flex flex-col sm:flex-row sm:justify-between gap-4 border-b border-line py-5"
      data-testid="rec-provider"
    >
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium uppercase tracking-wide text-muted">
          {p.profession}
        </p>

        <Link
          to={detailHref("professional", p.id)}
          className="block mt-1 text-base font-semibold text-ink hover:text-brand"
        >
          {p.title}
        </Link>

        <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-muted">
          <span>{p.experience_yrs} years experience</span>

          {p.location_label && (
            <span>{p.location_label}</span>
          )}

          {p.is_verified && (
            <span className="text-ok font-medium">Verified</span>
          )}

          {p.rating_count > 0 && (
            <span className="inline-flex items-center gap-1">
              <Stars value={p.rating_avg} />
              ({p.rating_count})
            </span>
          )}
        </div>

        <Why reasons={r.reasons} />
      </div>

      <ScoreBadge score={r.score} max={max} />
    </li>
  );
}

export default function RecommendationsPage() {
  const { districts } = useLocations();
  const { user } = useAuth();

  const [tab, setTab] = useState("properties");
  const [f, setF] = useState(EMPTY);
  const [applied, setApplied] = useState(EMPTY);
  const [limit, setLimit] = useState("10");
  const [errs, setErrs] = useState({});
  const [cats, setCats] = useState([]);

  useEffect(() => {
    api.getCategories().then(setCats).catch(() => setCats([]));
  }, []);

  const kind = tab === "properties" ? "property_type" : "provider_type";

  const catOptions = useMemo(
    () => cats.filter((c) => c.kind === kind),
    [cats, kind]
  );

  const params = useMemo(() => {
    const p = tab === "properties"
      ? {
          category: applied.category,
          district: applied.district,
          municipality: applied.municipality,
          min_price: applied.min_price,
          max_price: applied.max_price,
          bedrooms: applied.bedrooms,
          min_area: applied.min_area,
          features: applied.features,
        }
      : {
          category: applied.category,
          district: applied.district,
          min_experience: applied.min_experience,
        };

    return { ...p, limit };
  }, [tab, applied, limit]);

  const state = useAsync(
    () =>
      tab === "properties"
        ? api.getPropertyRecommendations(params)
        : api.getProviderRecommendations(params),
    [tab, JSON.stringify(params), user?.id]
  );

  const set = (k) => (e) =>
    setF((s) => ({ ...s, [k]: e.target.value }));

  function apply(e) {
    e.preventDefault();

    const er = {};

    if (
      f.min_price &&
      f.max_price &&
      Number(f.min_price) > Number(f.max_price)
    ) {
      er.min_price = "Minimum price cannot be above maximum price";
    }

    for (const k of [
      "min_price",
      "max_price",
      "bedrooms",
      "min_area",
      "min_experience",
    ]) {
      if (
        f[k] !== "" &&
        (Number.isNaN(Number(f[k])) || Number(f[k]) < 0)
      ) {
        er[k] = "Enter a number, 0 or more";
      }
    }

    setErrs(er);

    if (!Object.keys(er).length) {
      setApplied(f);
    }
  }

  function reset() {
    setF(EMPTY);
    setApplied(EMPTY);
    setErrs({});
  }

  function switchTab(t) {
    setTab(t);
    setF(EMPTY);
    setApplied(EMPTY);
    setErrs({});
  }

  const results = state.data?.results ?? [];
  const max = results.reduce((m, r) => Math.max(m, r.score), 0);

  return (
    <ToolShell
      title="Recommendations"
      subtitle="Find properties and professionals that match your preferences."
      path="/recommendations"
    >
      {/* Personalization message */}
      <div className="mb-6 border-b border-line pb-4 text-sm text-muted">
        {user ? (
          "Recommendations are personalised using your saved properties."
        ) : (
          <>
            Showing general recommendations.{" "}
            <Link
              to="/login"
              state={{ from: "/recommendations" }}
              className="font-semibold text-brand underline"
            >
              Log in
            </Link>{" "}
            to get personalised results.
          </>
        )}
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Recommendation type"
        className="flex gap-7 border-b border-line mb-6"
      >
        {[
          ["properties", "Properties"],
          ["professionals", "Professionals"],
        ].map(([k, label]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => switchTab(k)}
            className={`border-b-2 px-1 pb-3 text-sm font-semibold transition-colors ${
              tab === k
                ? "border-brand text-brand"
                : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <form
        onSubmit={apply}
        className="border border-line rounded-sm p-4 sm:p-5 mb-7"
        aria-label="Refine recommendations"
        noValidate
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-ink">
            Refine results
          </h2>
          <button
            type="button"
            onClick={reset}
            className="text-xs text-muted hover:text-brand underline"
          >
            Clear filters
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field
            id="rc-cat"
            as="select"
            label={tab === "properties" ? "Property type" : "Profession"}
            value={f.category}
            onChange={set("category")}
          >
            <option value="">Any</option>
            {catOptions.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Field>

          <Field
            id="rc-district"
            label="District"
            list="rc-districts"
            value={f.district}
            onChange={set("district")}
            placeholder="Any district"
          />

          <datalist id="rc-districts">
            {districts.map((d) => <option key={d} value={d} />)}
          </datalist>

          {tab === "properties" ? (
            <>
              <Field
                id="rc-muni"
                label="Area / municipality"
                value={f.municipality}
                onChange={set("municipality")}
              />

              <Field
                id="rc-minp"
                label="Minimum price (NPR)"
                type="number"
                min="0"
                value={f.min_price}
                onChange={set("min_price")}
                error={errs.min_price}
              />

              <Field
                id="rc-maxp"
                label="Maximum price (NPR)"
                type="number"
                min="0"
                value={f.max_price}
                onChange={set("max_price")}
                error={errs.max_price}
              />

              <Field
                id="rc-bed"
                label="Bedrooms"
                type="number"
                min="0"
                value={f.bedrooms}
                onChange={set("bedrooms")}
                error={errs.bedrooms}
              />

              <Field
                id="rc-area"
                label="Minimum land area"
                type="number"
                min="0"
                value={f.min_area}
                onChange={set("min_area")}
                error={errs.min_area}
              />

              <Field
                id="rc-feat"
                label="Features"
                value={f.features}
                onChange={set("features")}
                placeholder="Parking, garden"
                hint="Comma separated"
              />
            </>
          ) : (
            <Field
              id="rc-exp"
              label="Minimum experience (years)"
              type="number"
              min="0"
              value={f.min_experience}
              onChange={set("min_experience")}
              error={errs.min_experience}
            />
          )}

          <Field
            id="rc-limit"
            as="select"
            label="Results per page"
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
          >
            {["5", "10", "20", "50"].map((n) => (
              <option key={n} value={n}>{n} results</option>
            ))}
          </Field>
        </div>

        <p className="mt-4 text-xs text-muted">
          Property type and district narrow the results. Other filters influence the matching score.
        </p>

        <div className="flex flex-wrap gap-3 mt-4">
          <button className="btn btn-primary">
            Update recommendations
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={reset}
          >
            Reset
          </button>
        </div>
      </form>

      {/* Results */}
      <Async
        state={state}
        skeletons={2}
        isEmpty={(d) => d.results.length === 0}
        empty={
          <Empty title="No matching recommendations">
            Try removing a filter. Only approved listings from other users are recommended.
          </Empty>
        }
      >
        {(data) => (
          <>
            {state.error && (
              <Notice kind="error">{state.error}</Notice>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3 mb-2">
              <h2 className="text-sm font-semibold text-ink">
                Results
              </h2>
              <p className="text-xs text-muted" role="status">
                {data.count} recommendation{data.count === 1 ? "" : "s"}
              </p>
            </div>

            <ul>
              {data.results.map((r) =>
                tab === "properties" ? (
                  <PropertyResult key={r.item.id} r={r} max={max} />
                ) : (
                  <ProfessionalResult key={r.item.id} r={r} max={max} />
                )
              )}
            </ul>

            <p className="mt-5 text-xs text-muted">
              {data.disclaimer}
            </p>
          </>
        )}
      </Async>
    </ToolShell>
  );
}
