export type OutboundLink = {
  link_domain: string;
  link_url: string;
};

function parseUrl(href: string, base: string): URL | undefined {
  try {
    return new URL(href, base);
  } catch {
    return undefined;
  }
}

export function outboundLink(href: string, pageUrl: string): OutboundLink | undefined {
  const url = parseUrl(href, pageUrl);
  if (!url || (url.protocol !== "http:" && url.protocol !== "https:")) return undefined;
  if (url.origin === new URL(pageUrl).origin) return undefined;
  return { link_domain: url.hostname, link_url: `${url.origin}${url.pathname}` };
}
