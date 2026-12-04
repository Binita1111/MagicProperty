import { useEffect, useRef, useState } from "react";
import { PHOTO_RULES, validatePhoto } from "../lib/fields";

export default function PhotoDrop({ file, onChange }) {
  const input = useRef(null);
  const [over, setOver] = useState(false);
  const [error, setError] = useState(null);
  const [preview, setPreview] = useState(null);

  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function take(f) {
    if (!f) return;
    const err = validatePhoto(f);
    setError(err);
    onChange(err ? null : f);
  }

  if (preview) {
    return (
      <div className="relative overflow-hidden rounded-xl border border-line">
        <img src={preview} alt="Selected photo preview" className="h-44 w-full object-cover" />
        <button type="button" onClick={() => onChange(null)} className="absolute right-2 top-2 cursor-pointer rounded-full bg-black/60 px-3 py-1 text-xs font-semibold text-white">
          Remove
        </button>
      </div>
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]); }}
        className={`flex w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed px-4 py-6 text-center transition ${
          over ? "border-brand bg-brand-50" : "border-line hover:border-brand"
        }`}
      >
        <span className="text-2xl" aria-hidden="true">🖼️</span>
        <span className="text-sm font-bold">Add photo</span>
        <span className="text-xs text-muted">Click or drag an image here ({PHOTO_RULES.label})</span>
      </button>
      <input ref={input} type="file" accept={PHOTO_RULES.types.join(",")} hidden onChange={(e) => take(e.target.files?.[0])} />
      {error && <p role="alert" className="mt-1.5 text-xs font-medium text-red-700">{error}</p>}
    </div>
  );
}
