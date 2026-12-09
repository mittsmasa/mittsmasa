import { describe, expect, test } from "vite-plus/test";
import { type CookieJar, createAnalytics, type PageContext } from "./client.ts";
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

function setup(options: { cookies?: Record<string, string>; referrer?: string } = {}) {
  const sent: { endpoint: string; events: EventInput[] }[] = [];
  const cookies = memoryCookies(options.cookies);
  const page = fakePage("https://blog.example/", options.referrer);
  let counter = 0;
  const analytics = createAnalytics({
    cookies: cookies.jar,
    page: page.page,
    transport: (endpoint, body) => {
      sent.push({ endpoint, events: (JSON.parse(body) as { events: EventInput[] }).events });
    },
    now: () => new Date("2026-12-09T00:00:00.000Z"),
    randomId: () => `id-${++counter}`,
  });
  const events = () => sent.flatMap((request) => request.events);
  return { analytics, sent, events, cookies, go: page.go };
}

describe("createAnalytics", () => {
  test("track は名前とプロパティを /api/events に送る", () => {
    const { analytics, sent } = setup();

    analytics.track("share_click", { target: "x" });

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
    const { analytics, events, cookies } = setup();

    analytics.track("first");
    analytics.track("second");

    const [first, second] = events();
    expect(first?.anonymousId).toBe(cookies.values.get("analytics_anonymous_id"));
    expect(first?.sessionId).toBe(cookies.values.get("analytics_session_id"));
    expect(second?.anonymousId).toBe(first?.anonymousId);
    expect(second?.sessionId).toBe(first?.sessionId);
  });

  test("既にある Cookie の ID を使う", () => {
    const { analytics, events } = setup({
      cookies: { analytics_anonymous_id: "known-anon", analytics_session_id: "known-session" },
    });

    analytics.track("click");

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
    const { analytics, events } = setup();

    analytics.pageView({ section: "top" });

    expect(events()[0]).toMatchObject({
      name: "page_view",
      path: "/",
      properties: { title: "title of /", section: "top" },
    });
  });

  test("最初の page_view の参照元は document.referrer で、クエリを外す", () => {
    const { analytics, events } = setup({ referrer: "https://search.example/?q=secret" });

    analytics.pageView();

    expect(events()[0]?.referrer).toBe("https://search.example/");
  });

  test("画面遷移の後の page_view は、直前のページを参照元にする", () => {
    const { analytics, events, go } = setup({ referrer: "https://search.example/" });

    analytics.pageView();
    go("https://blog.example/posts/hello/?utm_source=x");
    analytics.pageView();
    analytics.track("scroll_end");

    const [, second, third] = events();
    expect(second).toMatchObject({ path: "/posts/hello/", referrer: "https://blog.example/" });
    expect(third?.referrer).toBe("https://blog.example/");
  });

  test("setUserId の後のイベントにはユーザー ID が付き、null で外れる", () => {
    const { analytics, events } = setup();

    analytics.setUserId("user-1");
    analytics.track("a");
    analytics.setUserId(null);
    analytics.track("b");

    expect(events().map((event) => event.userId)).toEqual(["user-1", null]);
  });
});
