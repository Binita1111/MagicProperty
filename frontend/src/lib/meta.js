export const TYPE_META = {
  property: { label: "Property", plural: "Properties", emoji: "🏠", prefix: "P", tint: "#E6F2EC" },
  service: { label: "Service", plural: "Services", emoji: "🛠️", prefix: "S", tint: "#FBF0E1" },
  professional: { label: "Professional", plural: "Professionals", emoji: "🧰", prefix: "PR", tint: "#F1E9F7" },
};

export function isFeedType(v) {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(TYPE_META, v);
}

export function initials(name) {
  const letters = (name ?? "")
    .replace(/[^A-Za-zÀ-ɏऀ-ॿ\s]/g, " ") // Latin + Devanagari letters
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase());
  return (letters[0] ?? "?") + (letters[1] ?? "");
}

export function timeAgo(iso, now = new Date()) {
  const s = Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d`;
  const w = Math.floor(d / 7);
  if (w < 5) return `${w}w`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function money(amount, currency = "NPR") {
  if (amount == null || amount === "") return "On request";
  return `${currency} ${new Intl.NumberFormat("en-IN").format(amount)}`;
}

export function titleCase(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : "";
}

/** Detail pages are addressed by the numeric database id: /property/12 */
export function detailHref(type, id) {
  return `/${type}/${id}`;
}

/** P012 / S004 / PR002 — display only */
export function displayCode(type, id) {
  return `${TYPE_META[type].prefix}${String(id).padStart(3, "0")}`;
}

const env = import.meta.env ?? {};
export const SITE_URL = (env.VITE_SITE_URL || (typeof window !== "undefined" ? window.location.origin : "http://localhost:5173")).replace(/\/$/, "");
