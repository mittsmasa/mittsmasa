import { SITE_LEAD, SITE_NAME, toAbsoluteUrl } from "../pages/site.ts";
import { feedPath, postPath, topPath } from "../paths.ts";
import type { PostMeta } from "../posts/post.ts";
import { escapeXml } from "./xml.ts";

function toItem({ slug, title, date, excerpt }: PostMeta): string {
  const url = escapeXml(toAbsoluteUrl(postPath(slug)));
  const publishedAt = new Date(`${date}T00:00:00+09:00`).toUTCString();
  return `    <item>
      <title>${escapeXml(title)}</title>
      <link>${url}</link>
      <guid>${url}</guid>
      <pubDate>${publishedAt}</pubDate>
      <description>${escapeXml(escapeXml(excerpt))}</description>
    </item>
`;
}

export function renderFeed(posts: readonly PostMeta[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(SITE_NAME)}</title>
    <link>${escapeXml(toAbsoluteUrl(topPath))}</link>
    <description>${escapeXml(SITE_LEAD)}</description>
    <language>ja</language>
    <atom:link href="${escapeXml(toAbsoluteUrl(feedPath))}" rel="self" type="application/rss+xml"/>
${posts.map(toItem).join("")}  </channel>
</rss>
`;
}
