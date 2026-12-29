export const topPath = "/";

export const feedPath = "/feed.xml";

export const sitemapPath = "/sitemap.xml";

export const robotsPath = "/robots.txt";

export const postListPattern = "/posts";

export const postListPath = "/posts/";

export const postPattern = "/posts/:slug";

export function postPath(slug: string): string {
  return `/posts/${slug}/`;
}
