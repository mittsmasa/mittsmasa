export type PropertyValue = string | number | boolean | null;

export type Properties = Record<string, PropertyValue>;

export type EventSource = "client" | "server";

export type EventInput = {
  id: string;
  name: string;
  occurredAt: string;
  anonymousId: string | null;
  userId: string | null;
  sessionId: string | null;
  path: string | null;
  referrer: string | null;
  properties: Properties;
};

export type StoredEvent = EventInput & {
  source: EventSource;
  receivedAt: string;
  userAgent: string | null;
  country: string | null;
};

export const PAGE_VIEW = "page_view";

export const EVENTS_ENDPOINT = "/api/events";

export const ANONYMOUS_ID_COOKIE = "analytics_anonymous_id";

export const SESSION_ID_COOKIE = "analytics_session_id";

export const ANONYMOUS_ID_MAX_AGE_SECONDS = 400 * 24 * 60 * 60;

export const SESSION_TIMEOUT_SECONDS = 30 * 60;

export const MAX_EVENTS_PER_REQUEST = 20;

export const MAX_BODY_BYTES = 32 * 1024;
