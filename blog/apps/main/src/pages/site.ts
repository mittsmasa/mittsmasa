export const SITE_ORIGIN = "https://mittsmasa-blog.mitts-3be.workers.dev";

export const SITE_NAME = "みつぶろ";

export const SITE_LEAD = "mittsmasa の記録です。";

export const AUTHOR_NAME = "mittsmasa";

export const COPYRIGHT = `© ${AUTHOR_NAME}`;

export function toAbsoluteUrl(pathOrUrl: string): string {
  return new URL(pathOrUrl, SITE_ORIGIN).href;
}
