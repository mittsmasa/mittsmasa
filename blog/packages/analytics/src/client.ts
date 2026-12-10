import { parseCookies, serializeCookie } from "./cookie.ts";
import {
  ANONYMOUS_ID_COOKIE,
  ANONYMOUS_ID_MAX_AGE_SECONDS,
  type EventInput,
  MAX_BODY_BYTES,
  MAX_EVENTS_PER_REQUEST,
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

export type PageLifecycle = {
  onHidden(listener: () => void): void;
};

export type ClientOptions = {
  endpoint?: string;
  cookies?: CookieJar;
  transport?: Transport;
  page?: PageContext;
  lifecycle?: PageLifecycle;
  now?: () => Date;
  randomId?: () => string;
};

export type EventCatalog = Record<string, Properties>;

export type EventName<Events extends EventCatalog> = Exclude<
  keyof Events & string,
  typeof PAGE_VIEW
>;

export type TrackArguments<P extends Properties> = {} extends P
  ? [properties?: P]
  : [properties: P];

export type Analytics<Events extends EventCatalog = EventCatalog> = {
  track<Name extends EventName<Events>>(name: Name, ...args: TrackArguments<Events[Name]>): void;
  pageView(properties?: Properties): void;
  setUserId(userId: string | null): void;
  flush(): void;
};

export const DEFAULT_ENDPOINT = "/api/events";

function documentCookies(): CookieJar {
  return {
    get: (name) => parseCookies(document.cookie).get(name),
    set: (name, value, maxAgeSeconds) => {
      document.cookie = serializeCookie(name, value, maxAgeSeconds, location.protocol === "https:");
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

function documentLifecycle(): PageLifecycle {
  return {
    onHidden(listener) {
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") listener();
      });
      window.addEventListener("pagehide", listener);
    },
  };
}

function batchBody(events: EventInput[]): string {
  return JSON.stringify({ events });
}

function byteLength(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}

function beacon(endpoint: string, body: string): void {
  if (navigator.sendBeacon(endpoint, new Blob([body], { type: "text/plain" }))) return;
  fetch(endpoint, { method: "POST", body, keepalive: true }).catch(() => undefined);
}

function pathOf(url: string): string {
  return new URL(url).pathname;
}

export function createAnalytics<Events extends EventCatalog = EventCatalog>(
  options: ClientOptions = {},
): Analytics<Events> {
  const endpoint = options.endpoint ?? DEFAULT_ENDPOINT;
  const cookies = options.cookies ?? documentCookies();
  const transport = options.transport ?? beacon;
  const page = options.page ?? locationPage();
  const now = options.now ?? (() => new Date());
  const randomId = options.randomId ?? (() => crypto.randomUUID());
  const lifecycle = options.lifecycle ?? documentLifecycle();
  const pending: EventInput[] = [];

  let userId: string | null = null;
  let referrer = withoutQuery(page.referrer());
  let currentUrl: string | null = null;

  function anonymousId(): string {
    const existing = cookies.get(ANONYMOUS_ID_COOKIE);
    if (existing !== undefined) return existing;
    const id = randomId();
    cookies.set(ANONYMOUS_ID_COOKIE, id, ANONYMOUS_ID_MAX_AGE_SECONDS);
    return id;
  }

  function extendSession(): string {
    const id = cookies.get(SESSION_ID_COOKIE) ?? randomId();
    cookies.set(SESSION_ID_COOKIE, id, SESSION_TIMEOUT_SECONDS);
    return id;
  }

  function flush(): void {
    if (pending.length === 0) return;
    transport(endpoint, batchBody(pending.splice(0)));
  }

  function enqueue(event: EventInput): void {
    if (pending.length > 0 && byteLength(batchBody([...pending, event])) > MAX_BODY_BYTES) {
      flush();
    }
    pending.push(event);
    if (pending.length >= MAX_EVENTS_PER_REQUEST) flush();
  }

  lifecycle.onHidden(flush);

  function send(name: string, properties: Properties): void {
    const event: EventInput = {
      id: randomId(),
      name,
      occurredAt: now().toISOString(),
      anonymousId: anonymousId(),
      userId,
      sessionId: extendSession(),
      path: pathOf(page.url()),
      referrer,
      properties,
    };
    enqueue(event);
  }

  return {
    track(name, ...[properties = {}]) {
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
    flush,
  };
}

export function trackPageViews(analytics: Pick<Analytics, "pageView">): () => void {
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
