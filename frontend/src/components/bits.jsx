import { useEffect } from "react";
import { TYPE_META, initials } from "../lib/meta";

const AVATAR_BG = {
  property: "#0e5e4e",
  service: "#b06a12",
  professional: "#6f3f97",
};

export function Avatar({ name, type, size = 44 }) {
  return (
    <span
      aria-hidden="true"
      className="grid shrink-0 place-items-center rounded-full font-bold text-white"
      style={{ width: size, height: size, background: AVATAR_BG[type], fontSize: size * 0.36 }}
    >
      {initials(name)}
    </span>
  );
}

const STATUS_STYLE = {
  active: "bg-[#e3f4ea] text-ok",
  approved: "bg-[#e3f4ea] text-ok",
  inactive: "bg-[#efefed] text-off",
  pending: "bg-[#fbf0dc] text-warn",
  rejected: "bg-[#fbe5e3] text-[#b3261e]",
  sold: "bg-[#e5ecf9] text-[#2c4f94]",
  new: "bg-[#fbf0dc] text-warn",
  responded: "bg-[#e3f4ea] text-ok",
  closed: "bg-[#efefed] text-off",
  accepted: "bg-[#e3f4ea] text-ok",
  completed: "bg-[#e5ecf9] text-[#2c4f94]",
  cancelled: "bg-[#efefed] text-off",
  succeeded: "bg-[#e3f4ea] text-ok",
  failed: "bg-[#fbe5e3] text-[#b3261e]",
  planning: "bg-[#e5ecf9] text-[#2c4f94]",
  in_progress: "bg-[#fbf0dc] text-warn",
  on_hold: "bg-[#efefed] text-off",
  not_started: "bg-[#efefed] text-off",
  skipped: "bg-[#efefed] text-off",
  hidden: "bg-[#fbe5e3] text-[#b3261e]",
  visible: "bg-[#e3f4ea] text-ok",
};

export function StatusPill({ status }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[status] ?? STATUS_STYLE.inactive}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {String(status).replace(/_/g, " ")}
    </span>
  );
}

export function Stars({ value }) {
  const full = Math.max(0, Math.min(5, Math.round(value || 0)));
  return (
    <span className="text-marigold" aria-label={`${value} out of 5`}>
      {"★".repeat(full)}
      <span className="text-line">{"★".repeat(5 - full)}</span>
    </span>
  );
}

/** items: [label, value][] */
export function KV({ items }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
      {items.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted">{k}</dt>
          <dd className="truncate text-sm font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Chip({ children }) {
  return <span className="rounded-full bg-canvas px-2.5 py-1 text-xs font-medium text-ink">{children}</span>;
}

/** Shown when a listing has no photo yet — keeps the feed rhythm like the prototype. */
export function Placeholder({ type, caption, tall = false }) {
  const m = TYPE_META[type];
  return (
    <div
      className={`relative flex w-full items-end overflow-hidden ${tall ? "h-64" : "h-36"}`}
      style={{ background: `linear-gradient(120deg, ${m.tint} 0%, #ffffff 140%)` }}
    >
      <span aria-hidden="true" className="absolute right-8 top-1/2 -translate-y-1/2 select-none text-[72px] leading-none opacity-40 grayscale-[30%]">
        {m.emoji}
      </span>
      {caption && <span className="m-4 rounded-full bg-white/80 px-3 py-1 text-xs font-semibold text-ink">{caption}</span>}
    </div>
  );
}

/** Grey card shapes while the feed loads. */
export function SkeletonCard() {
  return (
    <div className="card animate-pulse overflow-hidden" aria-hidden="true">
      <div className="flex items-center gap-3 p-4">
        <div className="h-11 w-11 rounded-full bg-canvas" />
        <div className="flex-1 space-y-2">
          <div className="h-3.5 w-2/3 rounded bg-canvas" />
          <div className="h-2.5 w-1/3 rounded bg-canvas" />
        </div>
      </div>
      <div className="space-y-2 px-4 pb-4">
        <div className="h-3 w-full rounded bg-canvas" />
        <div className="h-3 w-4/5 rounded bg-canvas" />
      </div>
      <div className="h-36 bg-canvas" />
    </div>
  );
}

/** Inline error / empty / info boxes */
export function Notice({ kind = "info", children }) {
  const style = kind === "error" ? "bg-red-50 text-red-800" : kind === "ok" ? "bg-[#e3f4ea] text-ok" : "bg-brand-50 text-brand";
  return <p role={kind === "error" ? "alert" : undefined} className={`rounded-lg p-3 text-sm ${style}`}>{children}</p>;
}

export function Empty({ icon = "🔎", title, children }) {
  return (
    <div className="card p-10 text-center">
      <p className="text-4xl" aria-hidden="true">{icon}</p>
      <p className="mt-3 font-bold">{title}</p>
      {children && <p className="mt-1 text-sm text-muted">{children}</p>}
    </div>
  );
}

/**
 * Shared loading / error / empty wrapper for useAsync() results.
 * `empty` is shown when the data is an empty array; `children(data)` renders the data.
 */
export function Async({ state, children, empty = null, skeletons = 1, isEmpty = (d) => Array.isArray(d) && d.length === 0 }) {
  if (state.loading && !state.data) {
    return (
      <div className="space-y-3" role="status" aria-label="Loading">
        {Array.from({ length: skeletons }, (_, i) => <SkeletonCard key={i} />)}
      </div>
    );
  }
  if (state.error && !state.data) {
    return (
      <Notice kind="error">
        {state.error}{" "}
        <button type="button" className="font-semibold underline" onClick={state.reload}>Retry</button>
      </Notice>
    );
  }
  if (state.data && isEmpty(state.data)) return empty;
  return children(state.data);
}

/** Label + control + inline error. `as` is input | select | textarea. */
export function Field({ id, label, error, hint, as = "input", children, className = "", ...rest }) {
  const common = {
    id,
    className: `input ${error ? "!border-red-500" : ""}`,
    "aria-invalid": !!error,
    "aria-describedby": error ? `${id}-err` : hint ? `${id}-hint` : undefined,
    ...rest,
  };
  return (
    <div className={className}>
      <label htmlFor={id} className="label">{label}{rest.required && <span className="text-red-600"> *</span>}</label>
      {as === "select" ? <select {...common}>{children}</select> : as === "textarea" ? <textarea rows={3} {...common} /> : <input {...common} />}
      {hint && !error && <p id={`${id}-hint`} className="mt-1 text-xs text-muted">{hint}</p>}
      {error && <p id={`${id}-err`} className="mt-1 text-xs font-medium text-red-700">{error}</p>}
    </div>
  );
}

/** Centered dialog with a title bar. Closes on Escape or backdrop click. */
export function Modal({ title, onClose, children, wide = false }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={`flex max-h-[92vh] w-full ${wide ? "max-w-3xl" : "max-w-xl"} flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl`}>
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 className="text-lg font-extrabold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-9 w-9 cursor-pointer place-items-center rounded-full bg-canvas text-muted hover:text-ink">✕</button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

/** Previous / next for DRF page-number lists. */
export function Pager({ page, count, pageSize = 12, onPage }) {
  const pages = Math.max(1, Math.ceil(count / pageSize));
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-between pt-2 text-sm">
      <button type="button" className="btn border border-line disabled:opacity-40" disabled={page <= 1} onClick={() => onPage(page - 1)}>← Previous</button>
      <span className="text-muted">Page {page} of {pages} · {count} total</span>
      <button type="button" className="btn border border-line disabled:opacity-40" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next →</button>
    </div>
  );
}

/** Horizontal progress bar. */
export function ProgressBar({ value, label }) {
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div>
      <div className="h-2.5 overflow-hidden rounded-full bg-canvas" role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100} aria-label={label || "Progress"}>
        <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${v}%` }} />
      </div>
    </div>
  );
}
