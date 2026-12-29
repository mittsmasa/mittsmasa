import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, test } from "vite-plus/test";
import { PRODUCTION_ORIGIN } from "../build/production-origin.ts";
import {
  DATABASE_ID,
  ENTRANCES_SQL,
  formatReport,
  POSTS_SQL,
  type RawResult,
  toBatch,
  toDays,
  toSource,
} from "./analytics-report.ts";

const appDir = join(import.meta.dirname, "..");
const SINCE = new Date("2026-12-01T00:00:00.000Z");

type TestEvent = {
  name?: string;
  at?: string;
  visitor?: string;
  session?: string;
  path?: string;
  referrer?: string | null;
  properties?: Record<string, unknown>;
};

function databaseWith(events: TestEvent[]): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(join(appDir, "migrations", "0001_create_analytics_events.sql"), "utf8"));
  const insert = db.prepare(
    `INSERT INTO analytics_events
       (id, name, source, occurred_at, received_at, anonymous_id, session_id, path, referrer, properties)
     VALUES (?, ?, 'client', ?, ?, ?, ?, ?, ?, ?)`,
  );
  events.forEach((event, index) => {
    const at = event.at ?? `2026-12-10T00:00:${String(index).padStart(2, "0")}.000Z`;
    insert.run(
      `event-${index}`,
      event.name ?? "page_view",
      at,
      at,
      event.visitor ?? "visitor-1",
      event.session ?? "session-1",
      event.path ?? "/posts/hajimeni/",
      event.referrer ?? null,
      JSON.stringify(event.properties ?? {}),
    );
  });
  return db;
}

function query(db: DatabaseSync, sql: string): RawResult {
  const rows = db.prepare(sql).all(SINCE.toISOString()) as Record<string, string | number | null>[];
  return { results: { columns: Object.keys(rows[0] ?? {}), rows: rows.map(Object.values) } };
}

const readToEnd = { name: "scroll", properties: { percent_scrolled: 100 } };

describe("POSTS_SQL", () => {
  test("記事ごとに閲覧数、人数、読了を数え、閲覧の多い順に並べる", () => {
    const db = databaseWith([
      { path: "/posts/tsunagari/" },
      {},
      {},
      { visitor: "visitor-2" },
      { ...readToEnd },
    ]);

    expect(query(db, POSTS_SQL).results.rows).toEqual([
      ["/posts/hajimeni", 3, 2, 1],
      ["/posts/tsunagari", 1, 1, 0],
    ]);
  });

  test("末尾のスラッシュが無い URL も同じ記事に数える", () => {
    const db = databaseWith([{ path: "/posts/hajimeni" }, { path: "/posts/hajimeni/" }]);

    expect(query(db, POSTS_SQL).results.rows).toEqual([["/posts/hajimeni", 2, 1, 0]]);
  });

  test("トップと記事一覧、ほかのイベント、期間より前の記録は数えない", () => {
    const db = databaseWith([
      { path: "/" },
      { path: "/posts/" },
      { name: "click" },
      { at: "2026-11-30T23:59:59.999Z" },
    ]);

    expect(query(db, POSTS_SQL).results.rows).toEqual([]);
  });
});

describe("ENTRANCES_SQL", () => {
  test("訪問ごとに、最初のページの参照元だけを数える", () => {
    const db = databaseWith([
      { referrer: "https://www.google.com/" },
      { path: "/posts/tsunagari/", referrer: `${PRODUCTION_ORIGIN}/posts/hajimeni/` },
      { session: "session-2", path: "/" },
    ]);

    expect(query(db, ENTRANCES_SQL).results.rows).toEqual([
      ["", null, 1],
      ["/posts/hajimeni", "https://www.google.com/", 1],
    ]);
  });
});

describe("toSource", () => {
  test.each([
    ["https://t.co/abc", "t.co"],
    [null, "（参照元なし）"],
    [`${PRODUCTION_ORIGIN}/posts/`, "（サイト内から再開）"],
    ["null/", "null/"],
  ])("%s は %s と出す", (referrer, source) => {
    expect(toSource(referrer)).toBe(source);
  });
});

describe("formatReport", () => {
  test("同じホストの参照元をまとめ、列をそろえて出す", () => {
    const db = databaseWith([
      { referrer: "https://t.co/a" },
      { ...readToEnd },
      { session: "session-2", referrer: "https://t.co/b" },
      { session: "session-3", path: "/" },
    ]);

    expect(formatReport(30, query(db, POSTS_SQL), query(db, ENTRANCES_SQL))).toBe(
      [
        "直近 30 日",
        "",
        "記事",
        "  閲覧  人数  読了  読了率  記事",
        "     2     1     1     50%  hajimeni",
        "",
        "流入元（訪問の最初のページで数える）",
        "  訪問  流入元",
        "     2  t.co",
        "     1  （参照元なし）",
        "",
        "最初に開いたページごとの流入元",
        "  訪問  ページと流入元",
        "     2  hajimeni ← t.co",
        "     1  / ← （参照元なし）",
      ].join("\n"),
    );
  });

  test("記録が無ければ、無いと出す", () => {
    const db = databaseWith([]);

    expect(formatReport(7, query(db, POSTS_SQL), query(db, ENTRANCES_SQL))).toContain(
      "記録がありません",
    );
  });

  test("外から送られたパスの制御文字は、端末に出さない", () => {
    const db = databaseWith([{ path: "/posts/\u001b[2Jx" }]);

    const report = formatReport(30, query(db, POSTS_SQL), query(db, ENTRANCES_SQL));
    expect(report).toContain("?[2Jx");
    expect(report).not.toContain("\u001b");
  });
});

describe("toDays", () => {
  test("1 以上の整数を受ける", () => {
    expect(toDays("7")).toBe(7);
  });

  test.each(["0", "-1", "1.5", "week", ""])("%s は受けない", (value) => {
    expect(() => toDays(value)).toThrow("--days");
  });
});

test("2 つの集計に、同じ開始時刻を渡す", () => {
  expect(JSON.parse(toBatch(SINCE))).toEqual([
    { sql: POSTS_SQL, params: ["2026-12-01T00:00:00.000Z"] },
    { sql: ENTRANCES_SQL, params: ["2026-12-01T00:00:00.000Z"] },
  ]);
});

test("DATABASE_ID は、cloudflare.config.ts の DB と同じにする", () => {
  expect(readFileSync(join(appDir, "cloudflare.config.ts"), "utf8")).toContain(
    `id: "${DATABASE_ID}"`,
  );
});
