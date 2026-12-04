import { useEffect, useMemo, useRef, useState } from "react";
import { TYPE_META } from "../lib/meta";
import { FEED_TYPES } from "../lib/types";
import { createFields, validate } from "../lib/fields";
import { createListing, getCategories } from "../lib/api";
import { useAuth } from "./AuthProvider";
import PhotoDrop from "./PhotoDrop";

function Input({ f, value, error, onChange }) {
  const id = `f-${f.name}`;
  const common = {
    id, name: f.name, value, required: f.required, placeholder: f.placeholder,
    "aria-invalid": !!error, "aria-describedby": error ? `${id}-err` : undefined,
    className: `input ${error ? "!border-red-500" : ""}`,
    onChange: (e) => onChange(e.target.value),
  };
  return (
    <div className={f.half ? "sm:col-span-1" : "sm:col-span-2"}>
      <label htmlFor={id} className="label">{f.label}{f.required && <span className="text-red-600"> *</span>}</label>
      {f.kind === "select" ? (
        <select {...common}>
          <option value="">Select…</option>
          {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      ) : f.kind === "textarea" ? (
        <textarea {...common} rows={3} />
      ) : (
        <>
          <input {...common} type={f.kind} min={f.min} max={f.max} step={f.step} list={f.list ? `${id}-list` : undefined} />
          {f.list && <datalist id={`${id}-list`}>{f.list.map((d) => <option key={d} value={d} />)}</datalist>}
        </>
      )}
      {error && <p id={`${id}-err`} className="mt-1 text-xs font-medium text-red-700">{error}</p>}
    </div>
  );
}

export default function CreateModal({ initialType, onClose, onCreated }) {
  const { provider, canPostProperty, canPostService, refreshProvider } = useAuth();
  const [type, setType] = useState(initialType);
  const [values, setValues] = useState({});
  const [errors, setErrors] = useState({});
  const [photo, setPhoto] = useState(null);
  const [cats, setCats] = useState([]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);
  const panel = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // which tabs this account may use (a service needs a professional profile first)
  const allowed = useMemo(() => FEED_TYPES.filter((t) =>
    t === "property" ? canPostProperty : canPostService && (t !== "service" || provider) && (t !== "professional" || !provider)),
  [canPostProperty, canPostService, provider]);

  const fields = useMemo(() => createFields(type, cats), [type, cats]);

  useEffect(() => { getCategories().then(setCats).catch(() => setCats([])); }, []);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") closeRef.current(); };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    panel.current?.querySelector("input,select,textarea")?.focus();
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, []);

  function switchType(t) {
    setType(t);
    setValues({});
    setErrors({});
    setFormError(null);
  }

  const valueOf = (f) => values[f.name] ?? f.defaultValue ?? "";

  async function submit(e) {
    e.preventDefault();
    const merged = Object.fromEntries(fields.map((f) => [f.name, valueOf(f)]));
    const errs = validate(fields, merged);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    setFormError(null);
    try {
      const { card, photoError } = await createListing(type, merged, photo);
      if (type === "professional") await refreshProvider();
      onCreated(card, photoError ? `${card.code} saved, but the photo failed: ${photoError}` : undefined);
    } catch (err) {
      setErrors(err?.fieldErrors ?? {});
      setFormError(err?.message || "Could not post. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby="create-title"
        className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 id="create-title" className="text-lg font-extrabold">
            {type === "professional" ? "Create your professional profile" : `Create ${TYPE_META[type].label.toLowerCase()}`}
          </h2>
          <button onClick={onClose} className="grid h-9 w-9 cursor-pointer place-items-center rounded-full bg-canvas text-muted hover:text-ink" aria-label="Close">✕</button>
        </div>

        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
          <div className="space-y-5 overflow-y-auto px-5 py-4">
            {allowed.length > 1 && (
              <fieldset>
                <legend className="label">What would you like to add?</legend>
                <div className="flex flex-wrap gap-1.5">
                  {allowed.map((t) => (
                    <button type="button" key={t} onClick={() => switchType(t)} aria-pressed={t === type}
                      className={`cursor-pointer rounded-full border px-3 py-1.5 text-sm font-semibold transition ${
                        t === type ? "border-brand bg-brand text-white" : "border-line bg-white hover:border-brand"}`}>
                      <span aria-hidden="true">{TYPE_META[t].emoji}</span> {TYPE_META[t].label}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}
            {type === "professional" && (
              <p className="rounded-lg bg-brand-50 p-3 text-xs leading-relaxed text-brand">
                You need a professional profile before you can list services. Admins verify profiles — the “Verified” badge appears after review.
              </p>
            )}
            {type === "property" && (
              <p className="rounded-lg bg-brand-50 p-3 text-xs leading-relaxed text-brand">
                New properties are reviewed by an administrator before buyers can see them.
              </p>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              {fields.map((f) => (
                <Input key={`${type}-${f.name}`} f={f} value={valueOf(f)} error={errors[f.name]}
                  onChange={(v) => {
                    setValues((s) => ({ ...s, [f.name]: v }));
                    if (errors[f.name]) setErrors(({ [f.name]: _gone, ...rest }) => rest);
                  }} />
              ))}
            </div>

            {type === "property" && (
              <div>
                <span className="label">Photo</span>
                <PhotoDrop file={photo} onChange={setPhoto} />
                {errors.image && <p className="mt-1 text-xs font-medium text-red-700">{errors.image}</p>}
              </div>
            )}

            {formError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{formError}</p>}
          </div>

          <div className="flex justify-end gap-2 border-t border-line bg-white px-5 py-3">
            <button type="button" onClick={onClose} className="btn btn-ghost">Cancel</button>
            <button type="submit" disabled={saving} className="btn btn-primary min-w-24 disabled:opacity-60">
              {saving ? "Posting…" : type === "professional" ? "Create profile" : "Post"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
