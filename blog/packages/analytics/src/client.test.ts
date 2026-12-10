import { describe, expect, expectTypeOf, test } from "vite-plus/test";
import {
  type Analytics,
  type CookieJar,
  createAnalytics,
  type EventName,
  type PageContext,
  type PageLifecycle,
  type TrackArguments,
} from "./client.ts";
import type { EventInput } from "./event.ts";

function memoryCookies(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  const maxAges = new Map<string, number>();
  const jar: CookieJar = {
    get: (name) => values.get(name),
    set: (name, value, maxAgeSeconds) => {
      values.set(name, value);
      maxAges.set(name, maxAgeSeconds);
    },
  };
  return { jar, values, maxAges };
}

function fakePage(initialUrl: string, referrer = "") {
  let url = initialUrl;
  const page: PageContext = {
    url: () => url,
    referrer: () => referrer,
    title: () => `title of ${new URL(url).pathname}`,
  };
  const go = (next: string) => {
    url = next;
  };
  return { page, go };
}

function fakeLifecycle() {
  const listeners: (() => void)[] = [];
  const lifecycle: PageLifecycle = {
    onHidden: (listener) => {
      listeners.push(listener);
    },
  };
  const hide = () => {
    for (const listener of listeners) listener();
  };
  return { lifecycle, hide };
}

function setup(options: { cookies?: Record<string, string>; referrer?: string } = {}) {
  const sent: { endpoint: string; events: EventInput[] }[] = [];
  const cookies = memoryCookies(options.cookies);
  const page = fakePage("https://blog.example/", options.referrer);
  const { lifecycle, hide } = fakeLifecycle();
  let counter = 0;
  const analytics = createAnalytics({
    cookies: cookies.jar,
    page: page.page,
    lifecycle,
    transport: (endpoint, body) => {
      sent.push({ endpoint, events: (JSON.parse(body) as { events: EventInput[] }).events });
    },
    now: () => new Date("2026-12-09T00:00:00.000Z"),
    randomId: () => `id-${++counter}`,
  });
  const events = () => sent.flatMap((request) => request.events);
  return { analytics, sent, events, cookies, go: page.go, hide };
}

describe("createAnalytics", () => {
  test("track は名前とプロパティを /api/events に送る", () => {
    const { analytics, sent, hide } = setup();

    analytics.track("share_click", { target: "x" });
    hide();

    expect(sent).toHaveLength(1);
    expect(sent[0]?.endpoint).toBe("/api/events");
    expect(sent[0]?.events[0]).toMatchObject({
      name: "share_click",
      occurredAt: "2026-12-09T00:00:00.000Z",
      path: "/",
      userId: null,
      properties: { target: "x" },
    });
  });

  test("匿名 ID とセッション ID は Cookie が無ければ作り、あれば使い続ける", () => {
    const { analytics, events, cookies, hide } = setup();

    analytics.track("first");
    analytics.track("second");
    hide();

    const [first, second] = events();
    expect(first?.anonymousId).toBe(cookies.values.get("analytics_anonymous_id"));
    expect(first?.sessionId).toBe(cookies.values.get("analytics_session_id"));
    expect(second?.anonymousId).toBe(first?.anonymousId);
    expect(second?.sessionId).toBe(first?.sessionId);
  });

  test("既にある Cookie の ID を使う", () => {
    const { analytics, events, hide } = setup({
      cookies: { analytics_anonymous_id: "known-anon", analytics_session_id: "known-session" },
    });

    analytics.track("click");
    hide();

    expect(events()[0]).toMatchObject({ anonymousId: "known-anon", sessionId: "known-session" });
  });

  test("匿名 ID の Cookie が既にあれば付け直さず、セッション Cookie だけを延ばす", () => {
    const { analytics, cookies } = setup({
      cookies: { analytics_anonymous_id: "known-anon", analytics_session_id: "known-session" },
    });

    analytics.track("click");

    expect(cookies.maxAges.has("analytics_anonymous_id")).toBe(false);
    expect(cookies.maxAges.get("analytics_session_id")).toBe(30 * 60);
  });

  test("送るたびにセッション Cookie の期限を 30 分に延ばし、匿名 ID は 400 日にする", () => {
    const { analytics, cookies } = setup();

    analytics.track("click");

    expect(cookies.maxAges.get("analytics_session_id")).toBe(30 * 60);
    expect(cookies.maxAges.get("analytics_anonymous_id")).toBe(400 * 24 * 60 * 60);
  });

  test("pageView は page_view として、パスとタイトルを送る", () => {
    const { analytics, events, hide } = setup();

    analytics.pageView({ section: "top" });
    hide();

    expect(events()[0]).toMatchObject({
      name: "page_view",
      path: "/",
      properties: { title: "title of /", section: "top" },
    });
  });

  test("最初の page_view の参照元は document.referrer で、クエリを外す", () => {
    const { analytics, events, hide } = setup({ referrer: "https://search.example/?q=secret" });

    analytics.pageView();
    hide();

    expect(events()[0]?.referrer).toBe("https://search.example/");
  });

  test("画面遷移の後の page_view は、直前のページを参照元にする", () => {
    const { analytics, events, go, hide } = setup({ referrer: "https://search.example/" });

    analytics.pageView();
    go("https://blog.example/posts/hello/?utm_source=x");
    analytics.pageView();
    analytics.track("scroll_end");
    hide();

    const [, second, third] = events();
    expect(second).toMatchObject({ path: "/posts/hello/", referrer: "https://blog.example/" });
    expect(third?.referrer).toBe("https://blog.example/");
  });

  test("setUserId の後のイベントにはユーザー ID が付き、null で外れる", () => {
    const { analytics, events, hide } = setup();

    analytics.setUserId("user-1");
    analytics.track("a");
    analytics.setUserId(null);
    analytics.track("b");
    hide();

    expect(events().map((event) => event.userId)).toEqual(["user-1", null]);
  });
});

describe("createAnalytics のまとめ送り", () => {
  test("画面が隠れるまでは送らず、隠れたら貯めた分を 1 回で順に送る", () => {
    const { analytics, sent, hide } = setup();

    analytics.pageView();
    analytics.track("scroll");
    analytics.track("click");
    const beforeHide = sent.length;
    hide();

    expect(beforeHide).toBe(0);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.events.map((event) => event.name)).toEqual(["page_view", "scroll", "click"]);
  });

  test("貯めた分が無ければ、画面が隠れても送らない", () => {
    const { analytics, sent, hide } = setup();

    analytics.track("click");
    hide();
    hide();

    expect(sent).toHaveLength(1);
  });

  test("20 件たまったら隠れるのを待たずに送り、21 件目からは次にまわす", () => {
    const { analytics, sent } = setup();

    for (let i = 0; i < 21; i++) analytics.track("click");

    expect(sent).toHaveLength(1);
    expect(sent[0]?.events).toHaveLength(20);
  });

  test("足すと 32 KiB を超えるときは、先に貯めた分を送ってから貯める", () => {
    const { analytics, sent, hide } = setup();
    const large = Object.fromEntries(
      Array.from({ length: 25 }, (_, i) => [`p${i}`, "x".repeat(500)]),
    );

    for (let i = 0; i < 3; i++) analytics.track("large", large);
    hide();

    expect(sent.map((request) => request.events.length)).toEqual([2, 1]);
  });

  test("flush を呼ぶと、画面が隠れていなくても送る", () => {
    const { analytics, sent } = setup();

    analytics.track("click");
    analytics.flush();

    expect(sent).toHaveLength(1);
  });
});

describe("createAnalytics のイベント対応表", () => {
  type Catalog = {
    share: { target: string };
    open: { from?: string };
    page_view: { title: string };
  };

  test("対応表のキーから page_view を除いたものが track の名前になる", () => {
    expectTypeOf<EventName<Catalog>>().toEqualTypeOf<"share" | "open">();
  });

  test("properties は名前ごとの型になり、必須のキーが無い名前だけ省略できる", () => {
    expectTypeOf<TrackArguments<Catalog["share"]>>().toEqualTypeOf<
      [properties: { target: string }]
    >();
    expectTypeOf<TrackArguments<Catalog["open"]>>().toEqualTypeOf<
      [properties?: { from?: string }]
    >();
    expectTypeOf<Analytics<Catalog>["track"]>().parameter(0).toEqualTypeOf<"share" | "open">();
  });

  test("対応表を渡さなければ、どの名前も Properties で送れる", () => {
    expectTypeOf<EventName<Record<string, never>>>().toEqualTypeOf<string>();
  });

  test("対応表を付けても、送る中身は変わらない", () => {
    const sent: EventInput[] = [];
    const analytics = createAnalytics<Catalog>({
      cookies: memoryCookies().jar,
      page: fakePage("https://blog.example/").page,
      lifecycle: fakeLifecycle().lifecycle,
      transport: (_endpoint, body) => {
        sent.push(...(JSON.parse(body) as { events: EventInput[] }).events);
      },
    });

    analytics.track("share", { target: "x" });
    analytics.track("open");
    analytics.flush();

    expect(sent.map(({ name, properties }) => ({ name, properties }))).toEqual([
      { name: "share", properties: { target: "x" } },
      { name: "open", properties: {} },
    ]);
  });
});
