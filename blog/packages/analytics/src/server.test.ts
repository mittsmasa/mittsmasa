import { describe, expect, test, vi } from "vite-plus/test";
import type { StoredEvent } from "./event.ts";
import {
  collectEvents,
  createServerTracker,
  type D1Database,
  type D1Statement,
  d1Store,
  type EventStore,
  type RateLimiter,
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

function recordingLimiter(success: boolean): RateLimiter & { keys: string[] } {
  const keys: string[] = [];
  return {
    keys,
    async limit({ key }) {
      keys.push(key);
      return { success };
    },
  };
}

function failingStore(): EventStore {
  return {
    async insert() {
      throw new Error("no such table: analytics_events");
    },
  };
}

function streamOf(text: string): ReadableStream<Uint8Array> {
  const bytes = new TextEncoder().encode(text);
  return new ReadableStream({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
}

function post(
  body: string | ReadableStream<Uint8Array>,
  headers: Record<string, string> = {},
): Request {
  return new Request("https://blog.example/api/events", {
    method: "POST",
    body,
    headers: { "user-agent": "Mozilla/5.0", ...headers },
    duplex: "half",
  } as RequestInit);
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

describe("collectEvents の回数制限", () => {
  test("limiter が拒むと保存せず、Set-Cookie も付けずに 429 を返す", async () => {
    const store = memoryStore();

    const response = await collectEvents(post(JSON.stringify({ events: [clientEvent] })), store, {
      limiter: recordingLimiter(false),
    });

    expect(response.status).toBe(429);
    expect(store.events).toEqual([]);
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  test("limiter には cf-connecting-ip の値をキーとして渡す", async () => {
    const limiter = recordingLimiter(true);

    await collectEvents(
      post(JSON.stringify({ events: [clientEvent] }), { "cf-connecting-ip": "203.0.113.7" }),
      memoryStore(),
      { limiter },
    );

    expect(limiter.keys).toEqual(["203.0.113.7"]);
  });

  test("limiter を渡さなければ制限せずに保存する", async () => {
    const store = memoryStore();

    const response = await collectEvents(post(JSON.stringify({ events: [clientEvent] })), store);

    expect(response.status).toBe(204);
    expect(store.events).toHaveLength(1);
  });
});

describe("collectEvents の Set-Cookie", () => {
  test("保存したら、匿名 ID を 400 日、セッション ID を 30 分の Cookie として付け直す", async () => {
    const response = await collectEvents(
      post(JSON.stringify({ events: [clientEvent] })),
      memoryStore(),
    );

    expect(response.headers.getSetCookie()).toEqual([
      "analytics_anonymous_id=anon; Max-Age=34560000; Path=/; SameSite=Lax; Secure",
      "analytics_session_id=session; Max-Age=1800; Path=/; SameSite=Lax; Secure",
    ]);
  });

  test("http のページでは Secure を付けない", async () => {
    const request = new Request("http://localhost:8787/api/events", {
      method: "POST",
      body: JSON.stringify({ events: [clientEvent] }),
    });

    const response = await collectEvents(request, memoryStore());

    expect(response.headers.getSetCookie()).toEqual([
      "analytics_anonymous_id=anon; Max-Age=34560000; Path=/; SameSite=Lax",
      "analytics_session_id=session; Max-Age=1800; Path=/; SameSite=Lax",
    ]);
  });

  test("ID の無いイベントでは、その Cookie を付けない", async () => {
    const event = { ...clientEvent, anonymousId: null, sessionId: undefined };

    const response = await collectEvents(post(JSON.stringify({ events: [event] })), memoryStore());

    expect(response.headers.getSetCookie()).toEqual([]);
  });

  test("ボットとして捨てた 204 には Set-Cookie を付けない", async () => {
    const response = await collectEvents(
      post(JSON.stringify({ events: [clientEvent] }), { "user-agent": "Googlebot/2.1" }),
      memoryStore(),
    );

    expect(response.status).toBe(204);
    expect(response.headers.getSetCookie()).toEqual([]);
  });
});

describe("collectEvents の本文の大きさ", () => {
  test("content-length が上限を超えると、本文を読まずに 413 を返す", async () => {
    const request = post(JSON.stringify({ events: [clientEvent] }), {
      "content-length": String(33 * 1024),
    });

    const response = await collectEvents(request, memoryStore());

    expect(response.status).toBe(413);
    expect(request.bodyUsed).toBe(false);
  });

  test("content-length が無くても、上限を超えた時点で読むのをやめて 413 を返す", async () => {
    const store = memoryStore();

    const response = await collectEvents(post(streamOf("x".repeat(33 * 1024))), store);

    expect(response.status).toBe(413);
    expect(store.events).toEqual([]);
  });
});

describe("collectEvents の保存の失敗", () => {
  test("保存に失敗したらログに残し、Set-Cookie を付けずに 503 を返す", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const response = await collectEvents(
      post(JSON.stringify({ events: [clientEvent] })),
      failingStore(),
    );

    expect(response.status).toBe(503);
    expect(response.headers.getSetCookie()).toEqual([]);
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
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
