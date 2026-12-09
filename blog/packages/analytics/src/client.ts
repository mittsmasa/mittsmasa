import { parseCookies } from "./cookie.ts";
import {
  ANONYMOUS_ID_COOKIE,
  ANONYMOUS_ID_MAX_AGE_SECONDS,
  type EventInput,
  PAGE_VIEW,
  type Properties,
  SESSION_ID_COOKIE,
  SESSION_TIMEOUT_SECONDS,
} from "./event.ts";
import { withoutQuery } from "./url.ts";

export type { EventInput, Properties, PropertyValue } from "./event.ts";
export { PAGE_VIEW } from "./event.ts";

export type CookieJar = {
  get(name: string): string | undefined;
  set(name: string, value: string, maxAgeSeconds: number): void;
};

export type Transport = (endpoint: string, body: string) => void;

export type PageContext = {
  url(): string;
  referrer(): string;
  title(): string;
};

export type ClientOptions = {
  endpoint?: string;
  cookies?: CookieJar;
  transport?: Transport;
  page?: PageContext;
  now?: () => Date;
  randomId?: () => string;
};

export type Analytics = {
  track(name: string, properties?: Properties): void;
  pageView(properties?: Properties): void;
  setUserId(userId: string | null): void;
};

export const DEFAULT_ENDPOINT = "/api/events";

function documentCookies(): CookieJar {
  return {
    get: (name) => parseCookies(document.cookie).get(name),
    set: (name, value, maxAgeSeconds) => {
      const secure = location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `${name}=${encodeURIComponent(value)}; Max-Age=${maxAgeSeconds}; Path=/; SameSite=Lax${secure}`;
    },
  };
}

function locationPage(): PageContext {
  return {
    url: () => location.href,
    referrer: () => document.referrer,
    title: () => document.title,
  };
}

function beacon(endpoint: string, body: string): void {
  if (navigator.sendBeacon(endpoint, new Blob([body], { type: "text/plain" }))) return;
  fetch(endpoint, { method: "POST", body, keepalive: true }).catch(() => undefined);
}

function pathOf(url: string): string {
  return new URL(url).pathname;
}

export function createAnalytics(options: ClientOptions = {}): Analytics {
  const endpoint = options.endpoint ?? DEFAULT_ENDPOINT;
  const cookies = options.cookies ?? documentCookies();
  const transport = options.transport ?? beacon;
  const page = options.page ?? locationPage();
  const now = options.now ?? (() => new Date());
  const randomId = options.randomId ?? (() => crypto.randomUUID());

  let userId: string | null = null;
  let referrer = withoutQuery(page.referrer());
  let currentUrl: string | null = null;

  function keepId(name: string, maxAgeSeconds: number): string {
    const id = cookies.get(name) ?? randomId();
    cookies.set(name, id, maxAgeSeconds);
    return id;
  }

  function send(name: string, properties: Properties): void {
    const event: EventInput = {
      id: randomId(),
      name,
      occurredAt: now().toISOString(),
      anonymousId: keepId(ANONYMOUS_ID_COOKIE, ANONYMOUS_ID_MAX_AGE_SECONDS),
      userId,
      sessionId: keepId(SESSION_ID_COOKIE, SESSION_TIMEOUT_SECONDS),
      path: pathOf(page.url()),
      referrer,
      properties,
    };
    transport(endpoint, JSON.stringify({ events: [event] }));
  }

  return {
    track(name, properties = {}) {
      send(name, properties);
    },
    pageView(properties = {}) {
      const url = page.url();
      if (currentUrl !== null && currentUrl !== url) {
        referrer = withoutQuery(currentUrl);
      }
      currentUrl = url;
      send(PAGE_VIEW, { title: page.title(), ...properties });
    },
    setUserId(id) {
      userId = id;
    },
  };
}

export function trackPageViews(analytics: Analytics): () => void {
  analytics.pageView();
  if (!("navigation" in window)) return () => undefined;
  let lastPath = location.pathname;
  const onNavigateSuccess = () => {
    if (location.pathname === lastPath) return;
    lastPath = location.pathname;
    analytics.pageView();
  };
  window.navigation.addEventListener("navigatesuccess", onNavigateSuccess);
  return () => window.navigation.removeEventListener("navigatesuccess", onNavigateSuccess);
}
