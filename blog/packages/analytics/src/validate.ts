import {
  type EventInput,
  MAX_EVENTS_PER_REQUEST,
  type Properties,
  type PropertyValue,
} from "./event.ts";

const NAME_PATTERN = /^[a-z][a-z0-9_]{0,39}$/;
const MAX_PROPERTIES = 25;
const MAX_STRING_LENGTH = 500;
const MAX_ID_LENGTH = 64;

export function isEventName(value: string): boolean {
  return NAME_PATTERN.test(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPropertyValue(value: unknown): value is PropertyValue {
  if (value === null || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  return typeof value === "string" && value.length <= MAX_STRING_LENGTH;
}

export function parseProperties(value: unknown): Properties | undefined {
  if (value === undefined) return {};
  if (!isRecord(value)) return undefined;
  const entries = Object.entries(value);
  if (entries.length > MAX_PROPERTIES) return undefined;
  const properties: Properties = {};
  for (const [key, entry] of entries) {
    if (!isEventName(key) || !isPropertyValue(entry)) return undefined;
    properties[key] = entry;
  }
  return properties;
}

function optionalString(value: unknown, maxLength: number): string | null | undefined {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string" || value.length > maxLength) return undefined;
  return value === "" ? null : value;
}

function parseTimestamp(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const time = Date.parse(value);
  return Number.isNaN(time) ? undefined : new Date(time).toISOString();
}

export function parseEventInput(value: unknown): EventInput | undefined {
  if (!isRecord(value)) return undefined;
  const { id, name } = value;
  if (typeof id !== "string" || id === "" || id.length > MAX_ID_LENGTH) return undefined;
  if (typeof name !== "string" || !isEventName(name)) return undefined;
  const occurredAt = parseTimestamp(value.occurredAt);
  const anonymousId = optionalString(value.anonymousId, MAX_ID_LENGTH);
  const userId = optionalString(value.userId, MAX_ID_LENGTH);
  const sessionId = optionalString(value.sessionId, MAX_ID_LENGTH);
  const path = optionalString(value.path, MAX_STRING_LENGTH);
  const referrer = optionalString(value.referrer, MAX_STRING_LENGTH);
  const properties = parseProperties(value.properties);
  if (
    occurredAt === undefined ||
    anonymousId === undefined ||
    userId === undefined ||
    sessionId === undefined ||
    path === undefined ||
    referrer === undefined ||
    properties === undefined
  ) {
    return undefined;
  }
  if (path !== null && !path.startsWith("/")) return undefined;
  return { id, name, occurredAt, anonymousId, userId, sessionId, path, referrer, properties };
}

export function parseEventBatch(value: unknown): EventInput[] | undefined {
  if (!isRecord(value) || !Array.isArray(value.events)) return undefined;
  const { events } = value;
  if (events.length === 0 || events.length > MAX_EVENTS_PER_REQUEST) return undefined;
  const parsed: EventInput[] = [];
  for (const event of events) {
    const input = parseEventInput(event);
    if (!input) return undefined;
    parsed.push(input);
  }
  return parsed;
}
