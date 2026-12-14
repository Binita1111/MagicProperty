import { useEffect, useMemo, useRef, useState } from "react";
import { PHOTO_RULES, validatePhoto } from "../lib/fields";

export const MAX_PHOTOS = 8;

/**
 * Multi-photo picker with previews.
 *  files        new File objects chosen in this form
 *  existing     images already saved on the property (edit mode): [{ id, image }]
 *  removedIds   ids of existing images the user marked for removal
 */
export default function PhotoDrop({ files = [], onChange, existing = [], removedIds = [], onRemoveExisting }) {
  const input = useRef(null);
  const [over, setOver] = useState(false);
  const [error, setError] = useState(null);
  const keptExisting = existing.filter((i) => !removedIds.includes(i.id));
  const total = files.length + keptExisting.length;

  const previews = useMemo(() => files.map((f) => ({ f, url: URL.createObjectURL(f) })), [files]);
  useEffect(() => () => previews.forEach((p) => URL.revokeObjectURL(p.url)), [previews]);

  function take(list) {
    const incoming = Array.from(list ?? []);
    if (!incoming.length) return;
    const accepted = [];
    let problem = null;
    for (const f of incoming) {
      const err = validatePhoto(f);
      if (err) problem = `${f.name}: ${err}`;
      else if (total + accepted.length >= MAX_PHOTOS) problem = `You can add up to ${MAX_PHOTOS} photos.`;
      else accepted.push(f);
    }
    setError(problem);
    if (accepted.length) onChange([...files, ...accepted]);
    if (input.current) input.current.value = "";
  }

  return (
    <div>
      {(keptExisting.length > 0 || previews.length > 0) && (
        <ul className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Selected photos">
          {keptExisting.map((i) => (
            <li key={`e${i.id}`} className="relative overflow-hidden rounded-lg border border-line">
              <img src={i.image} alt="Saved property photo" className="h-24 w-full object-cover" />
              <button type="button" onClick={() => onRemoveExisting?.(i.id)} className="absolute right-1 top-1 cursor-pointer rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white">Remove</button>
            </li>
          ))}
          {previews.map((p, idx) => (
            <li key={`n${idx}`} className="relative overflow-hidden rounded-lg border border-line">
              <img src={p.url} alt={`Preview of ${p.f.name}`} className="h-24 w-full object-cover" />
              <button type="button" onClick={() => onChange(files.filter((_, j) => j !== idx))} className="absolute right-1 top-1 cursor-pointer rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white">Remove</button>
            </li>
          ))}
        </ul>
      )}
      {total < MAX_PHOTOS && (
        <button
          type="button"
          onClick={() => input.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files); }}
          className={`flex w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed px-4 py-6 text-center transition ${over ? "border-brand bg-brand-50" : "border-line hover:border-brand"}`}
        >
          <span className="text-2xl" aria-hidden="true">🖼️</span>
          <span className="text-sm font-bold">{total ? "Add more photos" : "Add photos"}</span>
          <span className="text-xs text-muted">Click or drag images here ({PHOTO_RULES.label}) · {total}/{MAX_PHOTOS}</span>
        </button>
      )}
      <input ref={input} data-testid="photo-input" type="file" multiple accept={PHOTO_RULES.types.join(",")} hidden onChange={(e) => take(e.target.files)} />
      {error && <p role="alert" className="mt-1.5 text-xs font-medium text-red-700">{error}</p>}
    </div>
  );
}
