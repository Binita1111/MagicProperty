/**
 * Writes public/sitemap.xml before each build (`npm run build` runs it first).
 * Lists every public property, service and professional from the Django API.
 * Reads VITE_* values from .env / .env.local / .env.production if present.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const env = { ...process.env };
for (const f of [".env", ".env.local", ".env.production", ".env.production.local"]) {
  const p = join(root, f);
  if (!existsSync(p)) continue;
  for (const line of readFileSync(p, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*(VITE_[A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const SITE = (env.VITE_SITE_URL || "http://localhost:5173").replace(/\/$/, "");
const API = (env.VITE_API_URL || "").replace(/\/$/, "");

// Pull every public listing from the Django API (paginated). If the API is down the build still
// succeeds with the static pages only.
const API_ABS = /^https?:/.test(API) ? API : `${env.VITE_PROXY_TARGET || "http://127.0.0.1:8000"}${API || "/api"}`;
const SOURCES = { property: "/properties/", service: "/services/listings/", professional: "/services/providers/" };
const items = [];
try {
  for (const [type, path] of Object.entries(SOURCES)) {
    for (let page = 1; page <= 50; page++) {
      const res = await fetch(`${API_ABS}${path}?page=${page}`);
      if (!res.ok) throw new Error(`${path} returned ${res.status}`);
      const body = await res.json();
      for (const r of body.results) items.push({ type, id: r.id, created_at: r.created_at ?? new Date().toISOString() });
      if (!body.next) break;
    }
  }
} catch (e) {
  console.warn(`sitemap: could not read the API (${e.message}) — writing static URLs only`);
}

const url = (loc, extra = "") => `  <url><loc>${loc}</loc>${extra}</url>`;
const xml = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  url(`${SITE}/`, "<changefreq>hourly</changefreq><priority>1.0</priority>"),
  ...["property", "service", "professional"].map((t) =>
    url(`${SITE}/${t}`, "<changefreq>daily</changefreq><priority>0.8</priority>")),
  ...items.map((i) => url(`${SITE}/${i.type}/${i.id}`, `<lastmod>${i.created_at.slice(0, 10)}</lastmod><priority>0.6</priority>`)),
  "</urlset>",
  "",
].join("\n");

writeFileSync(join(root, "public", "sitemap.xml"), xml);

// keep robots.txt pointing at the absolute sitemap URL
const robotsPath = join(root, "public", "robots.txt");
const robots = readFileSync(robotsPath, "utf8").replace(/^Sitemap:.*$/m, `Sitemap: ${SITE}/sitemap.xml`);
writeFileSync(robotsPath, robots);

console.log(`sitemap.xml: ${items.length + 5} URLs (API) → ${SITE}`);
