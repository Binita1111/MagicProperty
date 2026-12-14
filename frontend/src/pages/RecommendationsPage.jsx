import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import * as api from "../lib/api";
import { detailHref, money } from "../lib/meta";
import { useAsync } from "../lib/useAsync";
import { useAuth } from "../components/AuthProvider";
import ToolShell from "../components/ToolsNav";
import { Async, Chip, Empty, Field, Notice, ProgressBar, Stars, StatusPill } from "../components/bits";
import { useLocations } from "../lib/useLocations";

const EMPTY = { category: "", district: "", municipality: "", min_price: "", max_price: "", bedrooms: "", min_area: "", features: "", min_experience: "" };

function ScoreBadge({ score, max }) {
  return (
    <div className="w-full sm:w-44">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted">Match score</p>
      <p className="text-xl font-extrabold text-brand" aria-label={`Match score ${score} points`}>{score} <span className="text-xs font-semibold text-muted">pts</span></p>
      <ProgressBar value={max > 0 ? (score / max) * 100 : 0} label="Score relative to the best match" />
    </div>
  );
}

function Why({ reasons }) {
  if (!reasons.length) return null;
  return (
    <div className="mt-3">
      <p className="text-xs font-bold uppercase tracking-wider text-muted">Why this was recommended</p>
      <ul className="mt-1 flex flex-wrap gap-1.5">
        {reasons.map((r) => <li key={r}><Chip>{r}</Chip></li>)}
      </ul>
    </div>
  );
}

function PropertyResult({ r, max }) {
  const p = r.item;
  return (
    <li className="card overflow-hidden sm:flex" data-testid="rec-property">
      {p.image_url ? (
        <img src={p.image_url} alt="" loading="lazy" className="h-44 w-full object-cover sm:h-auto sm:w-48" />
      ) : (
        <div className="grid h-32 w-full place-items-center bg-brand-50 text-4xl sm:h-auto sm:w-48" aria-hidden="true">🏠</div>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-3 p-4 sm:flex-row sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">{p.property_type}</p>
          <Link to={detailHref("property", p.id)} className="block truncate text-lg font-extrabold hover:text-brand">{p.title}</Link>
          <p className="text-sm text-muted">{p.location_label}</p>
          <p className="mt-1 font-bold text-brand">{money(p.price)}</p>
          {p.bedrooms > 0 && <p className="text-xs text-muted">{p.bedrooms} bed · {p.bathrooms} bath</p>}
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
    <li className="card flex flex-col gap-3 p-4 sm:flex-row sm:justify-between" data-testid="rec-provider">
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted">{p.profession}</p>
        <Link to={detailHref("professional", p.id)} className="block truncate text-lg font-extrabold hover:text-brand">{p.title}</Link>
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
          {p.experience_yrs} yrs experience{p.location_label ? ` · ${p.location_label}` : ""}
          {p.is_verified && <span className="font-semibold text-ok">✔ Verified</span>}
          {p.rating_count > 0 && <span className="inline-flex items-center gap-1"><Stars value={p.rating_avg} /> ({p.rating_count})</span>}
        </p>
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
  useEffect(() => { api.getCategories().then(setCats).catch(() => setCats([])); }, []);

  const kind = tab === "properties" ? "property_type" : "provider_type";
  const catOptions = useMemo(() => cats.filter((c) => c.kind === kind), [cats, kind]);

  const params = useMemo(() => {
    const p = tab === "properties"
      ? { category: applied.category, district: applied.district, municipality: applied.municipality, min_price: applied.min_price, max_price: applied.max_price, bedrooms: applied.bedrooms, min_area: applied.min_area, features: applied.features }
      : { category: applied.category, district: applied.district, min_experience: applied.min_experience };
    return { ...p, limit };
  }, [tab, applied, limit]);

  const state = useAsync(
    () => (tab === "properties" ? api.getPropertyRecommendations(params) : api.getProviderRecommendations(params)),
    [tab, JSON.stringify(params), user?.id]
  );

  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  function apply(e) {
    e.preventDefault();
    const er = {};
    if (f.min_price && f.max_price && Number(f.min_price) > Number(f.max_price)) er.min_price = "Minimum price cannot be above maximum price";
    for (const k of ["min_price", "max_price", "bedrooms", "min_area", "min_experience"]) {
      if (f[k] !== "" && (Number.isNaN(Number(f[k])) || Number(f[k]) < 0)) er[k] = "Enter a number, 0 or more";
    }
    setErrs(er);
    if (!Object.keys(er).length) setApplied(f);
  }
  function reset() { setF(EMPTY); setApplied(EMPTY); setErrs({}); }
  function switchTab(t) { setTab(t); setF(EMPTY); setApplied(EMPTY); setErrs({}); }

  const results = state.data?.results ?? [];
  const max = results.reduce((m, r) => Math.max(m, r.score), 0);

  return (
    <ToolShell
      title="Recommendations"
      subtitle="Ranked with simple, transparent matching rules. Every result shows the reasons behind its score."
      path="/recommendations"
    >
      <Notice>
        {user
          ? "Results are personalised using the properties you have saved. Save a few listings to improve them."
          : <>You are seeing general recommendations. <Link to="/login" state={{ from: "/recommendations" }} className="font-semibold underline">Log in</Link> and save properties to get personalised results.</>}
      </Notice>

      <div role="tablist" aria-label="Recommendation type" className="flex gap-2">
        {[["properties", "Properties"], ["professionals", "Professionals"]].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => switchTab(k)}
            className={`btn border ${tab === k ? "border-brand bg-brand text-white" : "border-line bg-white"}`}>{l}</button>
        ))}
      </div>

      <form onSubmit={apply} className="card space-y-3 p-4" aria-label="Refine recommendations" noValidate>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field id="rc-cat" as="select" label={tab === "properties" ? "Property type" : "Profession"} value={f.category} onChange={set("category")}>
            <option value="">Any</option>
            {catOptions.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Field>
          <Field id="rc-district" label="District" list="rc-districts" value={f.district} onChange={set("district")} placeholder="Any" />
          <datalist id="rc-districts">{districts.map((d) => <option key={d} value={d} />)}</datalist>
          {tab === "properties" ? (
            <>
              <Field id="rc-muni" label="Area / municipality" value={f.municipality} onChange={set("municipality")} />
              <Field id="rc-minp" label="Min price (NPR)" type="number" min="0" value={f.min_price} onChange={set("min_price")} error={errs.min_price} />
              <Field id="rc-maxp" label="Max price (NPR)" type="number" min="0" value={f.max_price} onChange={set("max_price")} error={errs.max_price} />
              <Field id="rc-bed" label="Bedrooms" type="number" min="0" value={f.bedrooms} onChange={set("bedrooms")} error={errs.bedrooms} />
              <Field id="rc-area" label="Min land area" type="number" min="0" value={f.min_area} onChange={set("min_area")} error={errs.min_area} />
              <Field id="rc-feat" label="Features" value={f.features} onChange={set("features")} placeholder="parking, garden" hint="Comma separated" />
            </>
          ) : (
            <Field id="rc-exp" label="Min experience (years)" type="number" min="0" value={f.min_experience} onChange={set("min_experience")} error={errs.min_experience} />
          )}
          <Field id="rc-limit" as="select" label="Show" value={limit} onChange={(e) => setLimit(e.target.value)}>
            {["5", "10", "20", "50"].map((n) => <option key={n} value={n}>{n} results</option>)}
          </Field>
        </div>
        <p className="text-xs text-muted">Property type and district narrow the results; the other options influence the score.</p>
        <div className="flex gap-2">
          <button className="btn btn-primary">Update recommendations</button>
          <button type="button" className="btn btn-ghost" onClick={reset}>Reset</button>
        </div>
      </form>

      <Async state={state} skeletons={2} isEmpty={(d) => d.results.length === 0}
        empty={<Empty icon="✨" title="No matching recommendations">Try removing a filter. Only approved listings from other users are recommended.</Empty>}>
        {(data) => (
          <>
            {state.error && <Notice kind="error">{state.error}</Notice>}
            <p className="text-sm text-muted" role="status">{data.count} recommendation{data.count === 1 ? "" : "s"}. Scores are rule points, not a percentage.</p>
            <ul className="space-y-3">
              {data.results.map((r) => tab === "properties"
                ? <PropertyResult key={r.item.id} r={r} max={max} />
                : <ProfessionalResult key={r.item.id} r={r} max={max} />)}
            </ul>
            <p className="text-xs text-muted">{data.disclaimer}</p>
          </>
        )}
      </Async>
    </ToolShell>
  );
}
