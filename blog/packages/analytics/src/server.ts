import { parseCookies, serializeCookie } from "./cookie.ts";
import {
  ANONYMOUS_ID_COOKIE,
  ANONYMOUS_ID_MAX_AGE_SECONDS,
  type EventInput,
  type EventSource,
  type Properties,
  SESSION_ID_COOKIE,
  SESSION_TIMEOUT_SECONDS,
  type StoredEvent,
} from "./event.ts";
import { withoutQuery } from "./url.ts";
import { isEventName, parseEventBatch, parseProperties } from "./validate.ts";

export type { EventInput, Properties, PropertyValue, StoredEvent } from "./event.ts";
export { PAGE_VIEW } from "./event.ts";

export type EventStore = {
  insert(events: StoredEvent[]): Promise<void>;
};

export type D1Statement = {
  bind(...values: unknown[]): D1Statement;
};

export type D1Database = {
  prepare(sql: string): D1Statement;
  batch(statements: D1Statement[]): Promise<unknown>;
};

export type Clock = {
  now?: () => Date;
  randomId?: () => string;
};

export type RateLimiter = {
  limit(options: { key: string }): Promise<{ success: boolean }>;
};

export type CollectOptions = {
  now?: () => Date;
  limiter?: RateLimiter;
};

const MAX_BODY_LENGTH = 32 * 1024;
const BOT_PATTERN = /bot|crawl|spider|slurp|headless|lighthouse/i;

const INSERT_EVENT = `INSERT OR IGNORE INTO analytics_events (
  id, name, source, occurred_at, received_at, anonymous_id, user_id, session_id,
  path, referrer, user_agent, country, properties
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

export function d1Store(db: D1Database): EventStore {
  return {
    async insert(events) {
      if (events.length === 0) return;
      await db.batch(
        events.map((event) =>
          db
            .prepare(INSERT_EVENT)
            .bind(
              event.id,
              event.name,
              event.source,
              event.occurredAt,
              event.receivedAt,
              event.anonymousId,
              event.userId,
              event.sessionId,
              event.path,
              event.referrer,
              event.userAgent,
              event.country,
              JSON.stringify(event.properties),
            ),
        ),
      );
    },
  };
}

function countryOf(request: Request): string | null {
  const cf: unknown = Reflect.get(request, "cf");
  if (typeof cf !== "object" || cf === null) return null;
  const country: unknown = Reflect.get(cf, "country");
  return typeof country === "string" && country !== "" ? country : null;
}

function stored(
  input: EventInput,
  source: EventSource,
  request: Request,
  receivedAt: Date,
): StoredEvent {
  return {
    ...input,
    referrer: input.referrer === null ? null : withoutQuery(input.referrer),
    source,
    receivedAt: receivedAt.toISOString(),
    userAgent: request.headers.get("user-agent"),
    country: countryOf(request),
  };
}

function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return origin === null || origin === new URL(request.url).origin;
}

function isBot(request: Request): boolean {
  return BOT_PATTERN.test(request.headers.get("user-agent") ?? "");
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

async function readBody(request: Request, maxBytes: number): Promise<string | undefined> {
  const declaredLength = Number(request.headers.get("content-length"));
  if (declaredLength > maxBytes) return undefined;
  if (request.body === null) return "";
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return undefined;
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

async function isRateLimited(request: Request, limiter: RateLimiter | undefined): Promise<boolean> {
  if (!limiter) return false;
  const key = request.headers.get("cf-connecting-ip") ?? "unknown";
  const { success } = await limiter.limit({ key });
  return !success;
}

function identityCookies(request: Request, events: EventInput[]): Headers {
  const headers = new Headers();
  const last = events.at(-1);
  const secure = new URL(request.url).protocol === "https:";
  if (last?.anonymousId) {
    headers.append(
      "set-cookie",
      serializeCookie(ANONYMOUS_ID_COOKIE, last.anonymousId, ANONYMOUS_ID_MAX_AGE_SECONDS, secure),
    );
  }
  if (last?.sessionId) {
    headers.append(
      "set-cookie",
      serializeCookie(SESSION_ID_COOKIE, last.sessionId, SESSION_TIMEOUT_SECONDS, secure),
    );
  }
  return headers;
}

export async function collectEvents(
  request: Request,
  store: EventStore,
  options: CollectOptions = {},
): Promise<Response> {
  if (request.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405, headers: { allow: "POST" } });
  }
  if (!isSameOrigin(request)) {
    return new Response("Forbidden", { status: 403 });
  }
  if (await isRateLimited(request, options.limiter)) {
    return new Response("Too Many Requests", { status: 429 });
  }
  const text = await readBody(request, MAX_BODY_LENGTH);
  if (text === undefined) {
    return new Response("Payload Too Large", { status: 413 });
  }
  const events = parseEventBatch(parseJson(text));
  if (!events) {
    return new Response("Bad Request", { status: 400 });
  }
  if (isBot(request)) {
    return new Response(null, { status: 204 });
  }
  const receivedAt = (options.now ?? (() => new Date()))();
  try {
    await store.insert(events.map((event) => stored(event, "client", request, receivedAt)));
  } catch (error) {
    console.error("analytics: failed to store events", error);
    return new Response("Service Unavailable", { status: 503 });
  }
  return new Response(null, { status: 204, headers: identityCookies(request, events) });
}

export type ServerTracker = {
  track(name: string, properties?: Properties, options?: { userId?: string | null }): Promise<void>;
};

export function createServerTracker(
  request: Request,
  store: EventStore,
  clock: Clock = {},
): ServerTracker {
  const now = clock.now ?? (() => new Date());
  const randomId = clock.randomId ?? (() => crypto.randomUUID());
  const cookies = parseCookies(request.headers.get("cookie") ?? "");
  const url = new URL(request.url);

  return {
    async track(name, properties = {}, options = {}) {
      if (!isEventName(name)) {
        throw new Error(`${name}: イベント名は英小文字で始まる snake_case にしてください`);
      }
      const parsedProperties = parseProperties(properties);
      if (!parsedProperties) {
        throw new Error(`${name}: プロパティの形が受け付けられません`);
      }
      const occurredAt = now();
      const input: EventInput = {
        id: randomId(),
        name,
        occurredAt: occurredAt.toISOString(),
        anonymousId: cookies.get(ANONYMOUS_ID_COOKIE) ?? null,
        userId: options.userId ?? null,
        sessionId: cookies.get(SESSION_ID_COOKIE) ?? null,
        path: url.pathname,
        referrer: request.headers.get("referer"),
        properties: parsedProperties,
      };
      await store.insert([stored(input, "server", request, occurredAt)]);
    },
  };
}
