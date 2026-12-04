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
};

export function StatusPill({ status }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[status] ?? STATUS_STYLE.inactive}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {status}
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
