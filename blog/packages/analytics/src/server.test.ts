import { describe, expect, test } from "vite-plus/test";
import type { StoredEvent } from "./event.ts";
import {
  collectEvents,
  createServerTracker,
  type D1Database,
  type D1Statement,
  d1Store,
  type EventStore,
} from "./server.ts";

function memoryStore(): EventStore & { events: StoredEvent[] } {
  const events: StoredEvent[] = [];
  return {
    events,
    async insert(batch) {
      events.push(...batch);
    },
  };
}

const clock = { now: () => new Date("2026-12-09T00:00:05.000Z"), randomId: () => "server-id" };

const clientEvent = {
  id: "client-id",
  name: "page_view",
  occurredAt: "2026-12-09T00:00:00.000Z",
  anonymousId: "anon",
  userId: null,
  sessionId: "session",
  path: "/posts/hello/",
  referrer: "https://search.example/?q=secret",
  properties: { title: "hello" },
};

function post(body: string, headers: Record<string, string> = {}): Request {
  return new Request("https://blog.example/api/events", {
    method: "POST",
    body,
    headers: { "user-agent": "Mozilla/5.0", ...headers },
  });
}

describe("collectEvents", () => {
  test("受け取ったイベントに受信時刻・UA・国を足して client として保存し、204 を返す", async () => {
    const store = memoryStore();
    const request = post(JSON.stringify({ events: [clientEvent] }), {
      origin: "https://blog.example",
    });
    Object.defineProperty(request, "cf", { value: { country: "JP" } });

    const response = await collectEvents(request, store, clock);

    expect(response.status).toBe(204);
    expect(store.events).toEqual([
      {
        ...clientEvent,
        referrer: "https://search.example/",
        source: "client",
        receivedAt: "2026-12-09T00:00:05.000Z",
        userAgent: "Mozilla/5.0",
        country: "JP",
      },
    ]);
  });

  test("POST 以外は 405 を返す", async () => {
    const response = await collectEvents(
      new Request("https://blog.example/api/events"),
      memoryStore(),
    );

    expect(response.status).toBe(405);
  });

  test("別オリジンからの送信は保存せず 403 を返す", async () => {
    const store = memoryStore();

    const response = await collectEvents(
      post(JSON.stringify({ events: [clientEvent] }), { origin: "https://evil.example" }),
      store,
    );

    expect(response.status).toBe(403);
    expect(store.events).toEqual([]);
  });

  test.each([
    ["JSON でない", "{"],
    ["形が合わない", JSON.stringify({ events: [{ ...clientEvent, name: "Bad Name" }] })],
  ])("本文が%sときは保存せず 400 を返す", async (_, body) => {
    const store = memoryStore();

    const response = await collectEvents(post(body), store);

    expect(response.status).toBe(400);
    expect(store.events).toEqual([]);
  });

  test("大きすぎる本文は 413 を返す", async () => {
    const response = await collectEvents(post("x".repeat(33 * 1024)), memoryStore());

    expect(response.status).toBe(413);
  });

  test("ボットの UA からの送信は 204 を返すが保存しない", async () => {
    const store = memoryStore();

    const response = await collectEvents(
      post(JSON.stringify({ events: [clientEvent] }), { "user-agent": "Googlebot/2.1" }),
      store,
    );

    expect(response.status).toBe(204);
    expect(store.events).toEqual([]);
  });
});

describe("createServerTracker", () => {
  test("Cookie の匿名 ID とセッション ID を使い、server として保存する", async () => {
    const store = memoryStore();
    const request = new Request("https://blog.example/api/comments?draft=1", {
      method: "POST",
      headers: {
        cookie: "analytics_anonymous_id=anon; analytics_session_id=session",
        referer: "https://blog.example/posts/hello/?from=top",
        "user-agent": "Mozilla/5.0",
      },
    });

    await createServerTracker(request, store, clock).track(
      "comment_post",
      { length: 120 },
      { userId: "user-1" },
    );

    expect(store.events).toEqual([
      {
        id: "server-id",
        name: "comment_post",
        source: "server",
        occurredAt: "2026-12-09T00:00:05.000Z",
        receivedAt: "2026-12-09T00:00:05.000Z",
        anonymousId: "anon",
        userId: "user-1",
        sessionId: "session",
        path: "/api/comments",
        referrer: "https://blog.example/posts/hello/",
        userAgent: "Mozilla/5.0",
        country: null,
        properties: { length: 120 },
      },
    ]);
  });

  test("Cookie が無ければ ID は null にする", async () => {
    const store = memoryStore();

    await createServerTracker(new Request("https://blog.example/"), store, clock).track("visit");

    expect(store.events[0]).toMatchObject({ anonymousId: null, sessionId: null, userId: null });
  });

  test("snake_case でない名前は保存せずに失敗させる", async () => {
    const store = memoryStore();
    const tracker = createServerTracker(new Request("https://blog.example/"), store, clock);

    await expect(tracker.track("Comment Post")).rejects.toThrow();
    expect(store.events).toEqual([]);
  });
});

describe("d1Store", () => {
  test("1 件ごとに INSERT を作り、まとめて batch で流す", async () => {
    const prepared: { sql: string; values: unknown[] }[] = [];
    const batches: D1Statement[][] = [];
    const db: D1Database = {
      prepare(sql) {
        const entry = { sql, values: [] as unknown[] };
        prepared.push(entry);
        const statement: D1Statement = {
          bind(...values) {
            entry.values = values;
            return statement;
          },
        };
        return statement;
      },
      async batch(statements) {
        batches.push(statements);
        return [];
      },
    };
    const event: StoredEvent = {
      ...clientEvent,
      source: "client",
      receivedAt: "2026-12-09T00:00:05.000Z",
      userAgent: "Mozilla/5.0",
      country: "JP",
    };

    await d1Store(db).insert([event, { ...event, id: "second" }]);

    expect(batches).toHaveLength(1);
    expect(batches[0]).toHaveLength(2);
    expect(prepared[0]?.sql).toContain("INSERT OR IGNORE INTO analytics_events");
    expect(prepared[0]?.values).toEqual([
      "client-id",
      "page_view",
      "client",
      "2026-12-09T00:00:00.000Z",
      "2026-12-09T00:00:05.000Z",
      "anon",
      null,
      "session",
      "/posts/hello/",
      "https://search.example/?q=secret",
      "Mozilla/5.0",
      "JP",
      '{"title":"hello"}',
    ]);
    expect(prepared[1]?.values[0]).toBe("second");
  });

  test("空の配列では DB を呼ばない", async () => {
    let called = false;
    const db: D1Database = {
      prepare() {
        called = true;
        throw new Error("呼ばれない");
      },
      async batch() {
        called = true;
        return [];
      },
    };

    await d1Store(db).insert([]);

    expect(called).toBe(false);
  });
});
