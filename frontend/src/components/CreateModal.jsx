
import { useEffect, useMemo, useRef, useState } from "react";
import { TYPE_META } from "../lib/meta";
import { FEED_TYPES } from "../lib/types";
import { createFields, validate } from "../lib/fields";
import {
  createListing,
  getCategories,
  getPropertyRaw,
  updateProperty,
} from "../lib/api";
import { useAuth } from "./AuthProvider";
import PhotoDrop from "./PhotoDrop";
import { useLocations } from "../lib/useLocations";

function Input({ f, value, error, onChange }) {
  const id = `f-${f.name}`;

  const common = {
    id,
    name: f.name,
    value,
    required: f.required,
    placeholder: f.placeholder,
    "aria-invalid": !!error,
    "aria-describedby": error ? `${id}-err` : undefined,
    className: `input ${error ? "!border-red-500" : ""}`,
    onChange: (e) => onChange(e.target.value),
  };

  return (
    <div className={f.half ? "sm:col-span-1" : "sm:col-span-2"}>
      <label htmlFor={id} className="label">
        {f.label}
        {f.required && <span className="text-red-600"> *</span>}
      </label>

      {f.kind === "select" ? (
        <select {...common}>
          <option value="">Select…</option>
          {f.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : f.kind === "textarea" ? (
        <textarea {...common} rows={3} />
      ) : (
        <>
          <input
            {...common}
            type={f.kind}
            min={f.min}
            max={f.max}
            step={f.step}
            list={f.list ? `${id}-list` : undefined}
          />

          {f.list && (
            <datalist id={`${id}-list`}>
              {f.list.map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
          )}
        </>
      )}

      {error && (
        <p id={`${id}-err`} className="mt-1 text-xs font-medium text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

export default function CreateModal({
  initialType,
  onClose,
  onCreated,
  editing = null,
}) {
  const {
    provider,
    canPostProperty,
    canPostService,
    refreshProvider,
  } = useAuth();

  const [type, setType] = useState(initialType);
  const [values, setValues] = useState({});
  const [errors, setErrors] = useState({});
  const [photos, setPhotos] = useState([]);
  const [existingImages, setExistingImages] = useState([]);
  const [removedIds, setRemovedIds] = useState([]);
  const [loadingRecord, setLoadingRecord] = useState(!!editing);
  const [cats, setCats] = useState([]);
  const [catState, setCatState] = useState("loading");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);

  const panel = useRef(null);
  const closeRef = useRef(onClose);

  closeRef.current = onClose;

  // Reset the form whenever the requested creation type changes.
  useEffect(() => {
    setType(initialType);
    setValues({});
    setErrors({});
    setPhotos([]);
    setExistingImages([]);
    setRemovedIds([]);
    setFormError(null);
  }, [initialType]);

  // Only show forms allowed for the current account.
  const allowed = useMemo(() => {
    if (editing) return ["property"];

    return FEED_TYPES.filter((t) => {
      if (t === "property") {
        return canPostProperty;
      }

      if (t === "professional") {
        return canPostService && !provider;
      }

      if (t === "service") {
        return canPostService && !!provider;
      }

      return false;
    });
  }, [editing, canPostProperty, canPostService, provider]);

  const loc = useLocations();

  // Build fields using backend categories and location suggestions.
  const fields = useMemo(
    () =>
      createFields(type, cats, loc.districts).map((f) =>
        f.name === "municipality"
          ? {
              ...f,
              list: loc.municipalitiesFor(values.district),
            }
          : f
      ),
    [type, cats, loc, values.district]
  );

  // Load categories from the backend.
  const loadCategories = () => {
    setCatState("loading");

    getCategories()
      .then((categories) => {
        setCats(categories);
        setCatState("ready");
      })
      .catch(() => {
        setCats([]);
        setCatState("error");
      });
  };

  useEffect(() => {
    loadCategories();
  }, []);

  // Load an existing property when editing.
  useEffect(() => {
    if (!editing) return;

    let live = true;

    getPropertyRaw(editing.id)
      .then((p) => {
        if (!live) return;

        const v = {};

        for (const k of [
          "title",
          "price",
          "district",
          "municipality",
          "ward",
          "address",
          "bedrooms",
          "bathrooms",
          "land_area",
          "area_unit",
          "building_area",
          "ownership_type",
          "latitude",
          "longitude",
          "description",
          "province",
        ]) {
          if (p[k] !== null && p[k] !== undefined) {
            v[k] = String(p[k]);
          }
        }

        v.category = String(p.category);
        v.features = (p.features ?? []).join(", ");

        setValues(v);
        setExistingImages(p.images ?? []);
      })
      .catch((e) => {
        if (live) {
          setFormError(e.message || "Could not load this listing.");
        }
      })
      .finally(() => {
        if (live) setLoadingRecord(false);
      });

    return () => {
      live = false;
    };
  }, [editing]);

  // Handle Escape and prevent background scrolling.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        closeRef.current();
      }
    };

    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";

    panel.current
      ?.querySelector("input,select,textarea")
      ?.focus();

    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, []);

  function switchType(nextType) {
    if (!allowed.includes(nextType)) return;

    setType(nextType);
    setValues({});
    setErrors({});
    setPhotos([]);
    setFormError(null);
  }

  const valueOf = (f) =>
    values[f.name] ?? f.defaultValue ?? "";

  async function submit(e) {
    e.preventDefault();

    if (!allowed.includes(type) && !editing) {
      setFormError("You are not allowed to create this listing.");
      return;
    }

    const merged = Object.fromEntries(
      fields.map((f) => [f.name, valueOf(f)])
    );

    const errs = validate(fields, merged);

    setErrors(errs);

    if (Object.keys(errs).length) return;

    setSaving(true);
    setFormError(null);

    try {
      const { card, photoError } = editing
        ? await updateProperty(
            editing.id,
            merged,
            photos,
            removedIds
          )
        : await createListing(
            type,
            merged,
            photos
          );

      if (type === "professional") {
        await refreshProvider();
      }

      onCreated(
        card,
        photoError
          ? `${card.code} saved, but a photo failed: ${photoError}`
          : undefined
      );
    } catch (err) {
      setErrors(err?.fieldErrors ?? {});
      setFormError(
        err?.message || "Could not post. Please try again."
      );
    } finally {
      setSaving(false);
    }
  }

  const title = editing
    ? "Edit property"
    : type === "professional"
      ? "Create your professional profile"
      : `Create ${TYPE_META[type]?.label?.toLowerCase() || "listing"}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-title"
        className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2
            id="create-title"
            className="text-lg font-extrabold"
          >
            {title}
          </h2>

          <button
            type="button"
            onClick={onClose}
            className="grid h-9 w-9 cursor-pointer place-items-center rounded-full bg-canvas text-muted hover:text-ink"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <form
          onSubmit={submit}
          noValidate
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="space-y-5 overflow-y-auto px-5 py-4">

            {/* Creation type selector */}
            {!editing && allowed.length > 1 && (
              <fieldset>
                <legend className="label">
                  What would you like to add?
                </legend>

                <div className="flex flex-wrap gap-1.5">
                  {allowed.map((t) => (
                    <button
                      type="button"
                      key={t}
                      onClick={() => switchType(t)}
                      aria-pressed={t === type}
                      className={`cursor-pointer rounded-full border px-3 py-1.5 text-sm font-semibold transition ${
                        t === type
                          ? "border-brand bg-brand text-white"
                          : "border-line bg-white hover:border-brand"
                      }`}
                    >
                      <span aria-hidden="true">
                        {TYPE_META[t]?.emoji}
                      </span>{" "}
                      {TYPE_META[t]?.label}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}

            {/* Professional information */}
            {type === "professional" && (
              <p className="rounded-lg bg-brand-50 p-3 text-xs leading-relaxed text-brand">
                Create your professional profile to appear under
                Professionals. Your profile may require administrator
                verification before the Verified badge appears.
              </p>
            )}

            {/* Property information */}
            {type === "property" && (
              <p className="rounded-lg bg-brand-50 p-3 text-xs leading-relaxed text-brand">
                {editing
                  ? "Saving changes sends this listing back for review before buyers see the update."
                  : "Your property listing will be reviewed before buyers can see it."}
              </p>
            )}

            {/* Loading existing property */}
            {loadingRecord && (
              <p className="text-sm text-muted" role="status">
                Loading your listing…
              </p>
            )}

            {/* Category loading */}
            {catState === "loading" && (
              <p className="text-xs text-muted" role="status">
                Loading categories…
              </p>
            )}

            {catState === "error" && (
              <p
                role="alert"
                className="rounded-lg bg-red-50 p-3 text-sm text-red-800"
              >
                Could not load the category list.{" "}
                <button
                  type="button"
                  className="font-semibold underline"
                  onClick={loadCategories}
                >
                  Try again
                </button>
              </p>
            )}

            {catState === "ready" &&
              fields.some(
                (f) =>
                  f.name === "category" &&
                  f.options.length === 0
              ) && (
                <p
                  role="alert"
                  className="rounded-lg bg-[#fbf0dc] p-3 text-sm text-warn"
                >
                  No categories are set up yet. An administrator
                  needs to add them.
                </p>
              )}

            {/* Dynamic fields */}
            <div className="grid gap-4 sm:grid-cols-2">
              {fields.map((f) => (
                <Input
                  key={`${type}-${f.name}`}
                  f={f}
                  value={valueOf(f)}
                  error={errors[f.name]}
                  onChange={(v) => {
                    setValues((s) => ({
                      ...s,
                      [f.name]: v,
                    }));

                    if (errors[f.name]) {
                      setErrors(({ [f.name]: _gone, ...rest }) => rest);
                    }
                  }}
                />
              ))}
            </div>

            {/* Property photos */}
            {type === "property" && (
              <div>
                <span className="label">Photos</span>

                <PhotoDrop
                  files={photos}
                  onChange={setPhotos}
                  existing={existingImages}
                  removedIds={removedIds}
                  onRemoveExisting={(id) =>
                    setRemovedIds((r) => [...r, id])
                  }
                />

                {errors.image && (
                  <p className="mt-1 text-xs font-medium text-red-700">
                    {errors.image}
                  </p>
                )}
              </div>
            )}

            {/* Form error */}
            {formError && (
              <p
                role="alert"
                className="rounded-lg bg-red-50 p-3 text-sm text-red-800"
              >
                {formError}
              </p>
            )}
          </div>

          {/* Footer */}
          <div className="flex justify-end gap-2 border-t border-line bg-white px-5 py-3">
            <button
              type="button"
              onClick={onClose}
              className="btn btn-ghost"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={saving || loadingRecord || allowed.length === 0}
              className="btn btn-primary min-w-24 disabled:opacity-60"
            >
              {saving
                ? editing
                  ? "Saving…"
                  : "Posting…"
                : editing
                  ? "Save changes"
                  : type === "professional"
                    ? "Create profile"
                    : "Post"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
