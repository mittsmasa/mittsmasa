import { toAbsoluteUrl } from "../pages/site.ts";
import { sitemapPath } from "../paths.ts";
import { escapeXml } from "./xml.ts";

export function renderSitemap(paths: readonly string[]): string {
  const urls = paths.map((path) => `  <url><loc>${escapeXml(toAbsoluteUrl(path))}</loc></url>\n`);
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join("")}</urlset>
`;
}

export function renderRobots(): string {
  return `User-agent: *
Allow: /

Sitemap: ${toAbsoluteUrl(sitemapPath)}
`;
}
