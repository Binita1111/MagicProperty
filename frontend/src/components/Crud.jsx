import { useState } from "react";
import { Async, Empty, Field, Modal, Notice, StatusPill } from "./bits";
import { useUI } from "./UIProvider";

/**
 * Schema-driven admin table + create/edit form.
 *
 * fields: [{ name, label, type: text|number|select|textarea|date|checkbox|lines, options: [[value,label]], required,
 *            hint, step, max, table: false (hide from table) }]
 * - "lines" is a textarea with one item per line, sent to the API as a JSON array of strings.
 * Server-side permissions still decide everything; this only provides the screen.
 */
export default function Crud({ title, hint, state, fields, blank, onCreate, onUpdate, onDelete, rowLabel, emptyText, transform, canCreate = true }) {
  const { toast, confirm } = useUI();
  const [form, setForm] = useState(null); // { id?, values }
  const [errs, setErrs] = useState({});
  const [formError, setFormError] = useState(null);
  const [busy, setBusy] = useState(false);

  const toForm = (row) => Object.fromEntries(fields.map((f) => {
    const v = row?.[f.name];
    return [f.name, f.type === "lines" ? (v ?? []).join("\n") : f.type === "checkbox" ? !!v : v ?? ""];
  }));
  const open = (row) => { setErrs({}); setFormError(null); setForm({ id: row?.id, values: row ? toForm(row) : { ...toForm(null), ...blank } }); };
  const set = (k, v) => setForm((s) => ({ ...s, values: { ...s.values, [k]: v } }));

  function payload(values) {
    const out = {};
    for (const f of fields) {
      let v = values[f.name];
      if (f.type === "lines") v = String(v).split("\n").map((x) => x.trim()).filter(Boolean);
      else if (f.type === "number") v = v === "" ? null : v;
      else if (f.type === "date") v = v === "" ? null : v;
      out[f.name] = v;
    }
    return transform ? transform(out, values) : out;
  }

  async function submit(e) {
    e.preventDefault();
    const er = {};
    for (const f of fields) {
      const v = form.values[f.name];
      if (f.required && (v === "" || v === null || v === undefined)) er[f.name] = `${f.label} is required`;
      if (f.type === "number" && v !== "" && Number.isNaN(Number(v))) er[f.name] = "Enter a number";
    }
    setErrs(er); setFormError(null);
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      if (form.id) await onUpdate(form.id, payload(form.values)); else await onCreate(payload(form.values));
      toast(form.id ? "Saved" : "Created");
      setForm(null); state.reload();
    } catch (x) { setErrs(x.fieldErrors ?? {}); setFormError(x.message); }
    finally { setBusy(false); }
  }

  async function remove(row) {
    if (!(await confirm({ title: `Delete ${rowLabel(row)}?`, body: "This cannot be undone. If it is in use the server may refuse.", confirmLabel: "Delete", danger: true }))) return;
    try { await onDelete(row.id); toast("Deleted"); state.reload(); } catch (x) { toast(x.message); }
  }

  const cols = fields.filter((f) => f.table !== false);
  const show = (f, row) => {
    const v = row[f.name];
    if (f.type === "checkbox") return <StatusPill status={v ? "visible" : "inactive"} />;
    if (f.type === "select") return f.options.find(([k]) => k === v)?.[1] ?? v ?? "—";
    if (f.type === "lines") return `${(v ?? []).length} item${(v ?? []).length === 1 ? "" : "s"}`;
    return v === "" || v == null ? "—" : String(v);
  };

  return (
    <section className="space-y-3" aria-label={title}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div><h2 className="text-lg font-extrabold">{title}</h2>{hint && <p className="text-sm text-muted">{hint}</p>}</div>
        {canCreate && <button className="btn btn-primary" onClick={() => open(null)}>＋ Add</button>}
      </div>
      <Async state={state} empty={<Empty icon="🗂️" title="Nothing here yet">{emptyText || "Add the first item."}</Empty>}>
        {(rows) => (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wider text-muted">
                <tr>{cols.map((f) => <th key={f.name} className="px-3 py-2">{f.label}</th>)}<th className="px-3 py-2 text-right">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => (
                  <tr key={r.id} data-testid="crud-row">
                    {cols.map((f) => <td key={f.name} className="max-w-[260px] truncate px-3 py-2">{show(f, r)}</td>)}
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      <button className="btn border border-line" onClick={() => open(r)} aria-label={`Edit ${rowLabel(r)}`}>Edit</button>{" "}
                      <button className="btn border border-line text-red-700" onClick={() => remove(r)} aria-label={`Delete ${rowLabel(r)}`}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Async>

      {form && (
        <Modal title={form.id ? `Edit ${title.toLowerCase()}` : `Add ${title.toLowerCase()}`} onClose={() => setForm(null)}>
          <form onSubmit={submit} noValidate className="space-y-3">
            {formError && <Notice kind="error">{formError}</Notice>}
            {fields.map((f) => f.type === "checkbox" ? (
              <label key={f.name} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={!!form.values[f.name]} onChange={(e) => set(f.name, e.target.checked)} /> {f.label}
              </label>
            ) : (
              <Field key={f.name} id={`cr-${f.name}`} label={f.label} required={f.required} error={errs[f.name]} hint={f.hint}
                as={f.type === "select" ? "select" : f.type === "textarea" || f.type === "lines" ? "textarea" : "input"}
                type={f.type === "number" ? "number" : f.type === "date" ? "date" : f.type === "textarea" || f.type === "lines" || f.type === "select" ? undefined : "text"}
                step={f.step} min={f.type === "number" ? "0" : undefined} value={form.values[f.name] ?? ""} onChange={(e) => set(f.name, e.target.value)}>
                {f.type === "select" && <>{!f.required && <option value="">—</option>}{f.type === "select" && f.required && form.values[f.name] === "" && <option value="">Select…</option>}{f.options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</>}
              </Field>
            ))}
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" className="btn btn-ghost" onClick={() => setForm(null)}>Cancel</button>
              <button className="btn btn-primary disabled:opacity-60" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
