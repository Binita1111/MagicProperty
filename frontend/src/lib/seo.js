/**
 * Per-page SEO for a single-page app. Google renders JavaScript, so tags set here
 * are what it indexes. Sets <title>, description, canonical, robots, Open Graph
 * and one JSON-LD block per page (the Organization block lives in index.html).
 */
import { useEffect } from "react";
import { SITE_URL } from "./meta";

const SITE = "MagicProperty";
const DEFAULT_TITLE = "MagicProperty — Property, Services & Professionals in Kathmandu Valley";

function upsert(selector, create) {
  let el = document.head.querySelector(selector);
  if (!el) { el = create(); document.head.appendChild(el); }
  return el;
}
function meta(attr, key, content) {
  const el = upsert(`meta[${attr}="${key}"]`, () => {
    const m = document.createElement("meta");
    m.setAttribute(attr, key);
    return m;
  });
  if (content == null) el.remove();
  else el.setAttribute("content", content);
}

/**
 * @param {{ title?: string, description?: string, path?: string, robots?: string, image?: string|null, jsonLd?: object[] }} seo
 */
export function useSeo({ title, description, path = "/", robots, image, jsonLd = [] }) {
  const ld = JSON.stringify(jsonLd);
  useEffect(() => {
    const full = title ? `${title} | ${SITE}` : DEFAULT_TITLE;
    const url = `${SITE_URL}${path}`;
    document.title = full;
    meta("name", "description", description);
    meta("name", "robots", robots);
    meta("property", "og:title", full);
    meta("property", "og:description", description);
    meta("property", "og:url", url);
    meta("property", "og:image", image || null);
    upsert('link[rel="canonical"]', () => {
      const l = document.createElement("link");
      l.rel = "canonical";
      return l;
    }).href = url;

    document.head.querySelectorAll("script[data-page-ld]").forEach((s) => s.remove());
    for (const block of JSON.parse(ld)) {
      const s = document.createElement("script");
      s.type = "application/ld+json";
      s.dataset.pageLd = "";
      s.textContent = JSON.stringify(block);
      document.head.appendChild(s);
    }
  }, [title, description, path, robots, image, ld]);
}
