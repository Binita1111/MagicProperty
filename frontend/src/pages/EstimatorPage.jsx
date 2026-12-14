import { useState } from "react";
import * as api from "../lib/api";
import { money, timeAgo } from "../lib/meta";
import { BASES, BUILDING_TYPES, COST_CATEGORIES, QUALITIES, labelOf } from "../lib/estimation";
import { useLocations } from "../lib/useLocations";
import { useAsync } from "../lib/useAsync";
import ToolShell from "../components/ToolsNav";
import { Async, Empty, Field, Notice } from "../components/bits";
import { useUI } from "../components/UIProvider";
import { useAuth } from "../components/AuthProvider";

const INIT = { title: "", district: "", municipality: "", building_type: "residential", built_up_area_sqft: "", floors: "1", quality: "standard", material_cost: "", labor_cost: "" };
const num = (v) => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(Number(v));

function validate(v) {
  const e = {};
  if (!v.district.trim()) e.district = "District is required";
  const area = Number(v.built_up_area_sqft);
  if (!v.built_up_area_sqft || Number.isNaN(area) || area < 1) e.built_up_area_sqft = "Enter the built-up area in sq ft (at least 1)";
  else if (area > 1_000_000) e.built_up_area_sqft = "Area is too large";
  const fl = Number(v.floors);
  if (!Number.isInteger(fl) || fl < 1 || fl > 50) e.floors = "Floors must be a whole number from 1 to 50";
  for (const k of ["material_cost", "labor_cost"]) {
    if (v[k] !== "" && (Number.isNaN(Number(v[k])) || Number(v[k]) < 0)) e[k] = "Enter 0 or more";
  }
  return e;
}

export function EstimateResult({ e }) {
  return (
    <section className="card space-y-4 p-5" aria-label="Estimate result" data-testid="estimate-result">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-muted">Indicative total</p>
        <p className="text-3xl font-extrabold text-brand" data-testid="estimate-total">{money(e.total_cost, e.currency)}</p>
        <p className="text-sm text-muted">
          {labelOf(BUILDING_TYPES, e.building_type)} · {num(e.built_up_area_sqft)} sq ft · {e.floors} floor{e.floors === 1 ? "" : "s"} · {labelOf(QUALITIES, e.quality)} · {e.district}
        </p>
      </div>
      {e.warnings?.length > 0 && (
        <div className="rounded-lg bg-[#fbf0dc] p-3 text-sm text-warn" role="note">
          <p className="font-bold">Not included in the total</p>
          <ul className="mt-1 list-disc pl-5">{e.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-sm">
          <caption className="sr-only">Cost breakdown</caption>
          <thead className="text-xs uppercase tracking-wider text-muted">
            <tr><th className="py-2 pr-3">Item</th><th className="pr-3">Basis</th><th className="pr-3 text-right">Quantity</th><th className="pr-3 text-right">Rate</th><th className="pr-3 text-right">Amount</th><th>Source · effective</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {e.breakdown.map((l, i) => {
              const name = l.label || labelOf(COST_CATEGORIES, l.category);
              // The API returns a line for every cost item; items with no configured rate have a null amount and are NOT in the total.
              if (l.amount == null) {
                return (
                  <tr key={`${l.category}-${i}`} className="text-muted" data-testid="unpriced-line">
                    <td className="py-2 pr-3 font-semibold">{name}</td>
                    <td colSpan={5} className="pr-3 italic">Not priced — no rate is configured, so this is not included in the total.</td>
                  </tr>
                );
              }
              return (
                <tr key={`${l.category}-${i}`} data-testid="priced-line">
                  <td className="py-2 pr-3 font-semibold">{name}</td>
                  <td className="pr-3 text-muted">{labelOf(BASES, l.basis)}</td>
                  <td className="pr-3 text-right">{l.quantity != null ? num(l.quantity) : "—"}</td>
                  <td className="pr-3 text-right">{l.rate != null ? num(l.rate) : "—"}</td>
                  <td className="pr-3 text-right font-semibold">{num(l.amount)}</td>
                  <td className="text-xs text-muted">{l.source || "—"}{l.effective_date ? ` · ${l.effective_date}` : ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">{e.disclaimer}</p>
    </section>
  );
}

function Rates() {
  const rates = useAsync(api.listRates, []);
  return (
    <details className="card p-4">
      <summary className="cursor-pointer font-bold">Rates used by the estimator (sources and dates)</summary>
      <div className="mt-3">
        <Async state={rates} empty={<Notice>No rates have been configured yet. An administrator must add them before estimates can be calculated.</Notice>}>
          {(xs) => (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="text-xs uppercase tracking-wider text-muted"><tr><th className="py-2 pr-3">Item</th><th className="pr-3">Applies to</th><th className="pr-3 text-right">Rate (NPR)</th><th>Source · effective</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {xs.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2 pr-3 font-semibold">{labelOf(COST_CATEGORIES, r.category)}</td>
                      <td className="pr-3 text-muted">{[r.district || "All districts", r.building_type ? labelOf(BUILDING_TYPES, r.building_type) : "any type", r.quality ? labelOf(QUALITIES, r.quality) : "any quality"].join(" · ")}</td>
                      <td className="pr-3 text-right">{num(r.rate_npr)} <span className="text-xs text-muted">({labelOf(BASES, r.basis).replace("NPR ", "")})</span></td>
                      <td className="text-xs text-muted">{r.source} · {r.effective_date}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Async>
      </div>
    </details>
  );
}

export default function EstimatorPage() {
  const { districts } = useLocations();
  const { isAdmin } = useAuth();
  const { toast, confirm } = useUI();
  const [v, setV] = useState(INIT);
  const [errs, setErrs] = useState({});
  const [formError, setFormError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const history = useAsync(api.listEstimates, []);
  const set = (k) => (e) => setV((s) => ({ ...s, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    const er = validate(v);
    setErrs(er); setFormError(null);
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const r = await api.createEstimate({ ...v, floors: Number(v.floors) });
      setResult(r); toast("Estimate calculated"); history.reload();
    } catch (x) {
      setErrs(x.fieldErrors ?? {}); setFormError(x.message); setResult(null);
    } finally { setBusy(false); }
  }

  async function remove(est) {
    if (!(await confirm({ title: "Delete this estimate?", body: "It will be removed from your history.", confirmLabel: "Delete", danger: true }))) return;
    try { await api.deleteEstimate(est.id); if (result?.id === est.id) setResult(null); toast("Estimate deleted"); history.reload(); }
    catch (x) { toast(x.message); }
  }

  return (
    <ToolShell title="Cost Estimator" subtitle="An indicative construction cost from rates configured on the platform. It is not a quotation." path="/estimator">
      <form onSubmit={submit} noValidate className="card space-y-4 p-5" aria-label="Estimate form">
        {formError && <Notice kind="error">{formError}{isAdmin && /rates/i.test(formError) ? " Add rates under Dashboard → Cost rates." : ""}</Notice>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="es-title" label="Project name (optional)" value={v.title} onChange={set("title")} maxLength={150} error={errs.title} className="sm:col-span-2" />
          <Field id="es-district" label="District" required list="es-districts" value={v.district} onChange={set("district")} error={errs.district} />
          <datalist id="es-districts">{districts.map((d) => <option key={d} value={d} />)}</datalist>
          <Field id="es-muni" label="Area / municipality" value={v.municipality} onChange={set("municipality")} error={errs.municipality} />
          <Field id="es-type" as="select" label="Building type" required value={v.building_type} onChange={set("building_type")} error={errs.building_type}>
            {BUILDING_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </Field>
          <Field id="es-quality" as="select" label="Construction quality" required value={v.quality} onChange={set("quality")} error={errs.quality}>
            {QUALITIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </Field>
          <Field id="es-area" label="Total built-up area (sq ft)" required type="number" min="1" step="any" value={v.built_up_area_sqft} onChange={set("built_up_area_sqft")} error={errs.built_up_area_sqft} />
          <Field id="es-floors" label="Number of floors" required type="number" min="1" max="50" step="1" value={v.floors} onChange={set("floors")} error={errs.floors} />
          <Field id="es-mat" label="Your material cost (NPR, optional)" type="number" min="0" value={v.material_cost} onChange={set("material_cost")} error={errs.material_cost} hint="Add this if you already have material quotes." />
          <Field id="es-lab" label="Your labor cost (NPR, optional)" type="number" min="0" value={v.labor_cost} onChange={set("labor_cost")} error={errs.labor_cost} hint="Add this if you already have a labor quote." />
        </div>
        <button className="btn btn-primary disabled:opacity-60" disabled={busy}>{busy ? "Calculating…" : "Calculate estimate"}</button>
      </form>

      {result && <EstimateResult e={result} />}
      <Rates />

      <section aria-label="Estimate history" className="space-y-3">
        <h2 className="font-extrabold">Your estimate history</h2>
        <Async state={history} empty={<Empty icon="🧮" title="No estimates yet">Calculate your first estimate above.</Empty>}>
          {(xs) => (
            <ul className="space-y-2">
              {xs.map((h) => (
                <li key={h.id} className="card flex flex-wrap items-center justify-between gap-2 p-3 text-sm" data-testid="estimate-row">
                  <div className="min-w-0">
                    <p className="font-bold">{h.title || `${labelOf(BUILDING_TYPES, h.building_type)} in ${h.district}`} · {money(h.total_cost, h.currency)}</p>
                    <p className="text-xs text-muted">{num(h.built_up_area_sqft)} sq ft · {h.floors} floor{h.floors === 1 ? "" : "s"} · {labelOf(QUALITIES, h.quality)} · {timeAgo(h.created_at)}</p>
                  </div>
                  <div className="flex gap-2">
                    <button className="btn border border-line" onClick={() => { setResult(h); window.scrollTo({ top: 0, behavior: "smooth" }); }}>View</button>
                    <button className="btn border border-line text-red-700" onClick={() => remove(h)}>Delete</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Async>
      </section>
    </ToolShell>
  );
}
