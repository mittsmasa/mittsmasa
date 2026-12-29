import { parseArgs } from "node:util";
import { PRODUCTION_ORIGIN } from "../build/production-origin.ts";
import { CF_PATH, run } from "./run.ts";

export const DATABASE_ID = "2dd6414c-6f52-43ee-85f9-65d678913705";

const DEFAULT_DAYS = "30";
const DAYS_FORMAT = /^[1-9][0-9]{0,3}$/;
const DAY_MS = 24 * 60 * 60 * 1000;
const POSTS_PREFIX = "/posts/";
const DIRECT = "（参照元なし）";
const INTERNAL = "（サイト内から再開）";

export const POSTS_SQL = `
SELECT rtrim(path, '/') AS page,
       sum(name = 'page_view') AS views,
       count(DISTINCT CASE WHEN name = 'page_view' THEN anonymous_id END) AS visitors,
       sum(name = 'scroll') AS reads
FROM analytics_events
WHERE occurred_at >= ?
  AND rtrim(path, '/') LIKE '/posts/%'
  AND (name = 'page_view'
       OR (name = 'scroll' AND json_extract(properties, '$.percent_scrolled') = 100))
GROUP BY page
ORDER BY views DESC, page`;

export const ENTRANCES_SQL = `
SELECT page, referrer, count(*) AS sessions
FROM (
  SELECT rtrim(path, '/') AS page, referrer,
         row_number() OVER (PARTITION BY session_id ORDER BY occurred_at, id) AS position
  FROM analytics_events
  WHERE occurred_at >= ? AND name = 'page_view' AND session_id IS NOT NULL
)
WHERE position = 1
GROUP BY page, referrer`;

type Cell = string | number | null;

export type RawResult = { results: { columns: string[]; rows: Cell[][] } };

type SourceCount = { page: string; source: string; sessions: number };

export function toDays(value: string): number {
  if (!DAYS_FORMAT.test(value)) {
    throw new Error(`--days は 1 から 9999 の整数で渡してください: ${value}`);
  }
  return Number(value);
}

export function toBatch(since: Date): string {
  const params = [since.toISOString()];
  return JSON.stringify([
    { sql: POSTS_SQL, params },
    { sql: ENTRANCES_SQL, params },
  ]);
}

export function toSource(referrer: string | null): string {
  if (referrer === null) return DIRECT;
  if (!URL.canParse(referrer)) return referrer;
  const { origin, host } = new URL(referrer);
  return origin === PRODUCTION_ORIGIN ? INTERNAL : host || referrer;
}

function printable(value: string): string {
  return value.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, "?");
}

function toPageLabel(page: string): string {
  if (page === "") return "/";
  return page.startsWith(POSTS_PREFIX) ? page.slice(POSTS_PREFIX.length) : page;
}

function mergeSources(entrances: RawResult): SourceCount[] {
  const merged = new Map<string, SourceCount>();
  for (const [page, referrer, sessions] of entrances.results.rows) {
    const entry = {
      page: toPageLabel(String(page ?? "")),
      source: toSource(referrer === null || referrer === undefined ? null : String(referrer)),
    };
    const key = JSON.stringify([entry.page, entry.source]);
    const total = (merged.get(key)?.sessions ?? 0) + Number(sessions);
    merged.set(key, { ...entry, sessions: total });
  }
  return [...merged.values()].sort((a, b) => b.sessions - a.sessions);
}

function sumBySource(counts: SourceCount[]): [string, number][] {
  const totals = new Map<string, number>();
  for (const { source, sessions } of counts) {
    totals.set(source, (totals.get(source) ?? 0) + sessions);
  }
  return [...totals].sort(([, a], [, b]) => b - a);
}

function displayWidth(text: string): number {
  return text.replace(/[^ -~]/gu, "  ").length;
}

function toTable(header: string[], rows: string[][]): string {
  if (rows.length === 0) return "  記録がありません";
  const lines = [header, ...rows.map((row) => row.map(printable))];
  const widths = header.map((_, column) =>
    Math.max(...lines.map((line) => displayWidth(line[column] ?? ""))),
  );
  return lines
    .map((line) => {
      const label = line.at(-1) ?? "";
      const numbers = line
        .slice(0, -1)
        .map((cell, column) => " ".repeat((widths[column] ?? 0) - displayWidth(cell)) + cell);
      return `  ${[...numbers, label].join("  ")}`;
    })
    .join("\n");
}

function toPercent(part: number, whole: number): string {
  return whole === 0 ? "-" : `${Math.round((part / whole) * 100)}%`;
}

export function formatReport(days: number, posts: RawResult, entrances: RawResult): string {
  const postRows = posts.results.rows.map(([page, views, visitors, reads]) => [
    String(views),
    String(visitors),
    String(reads),
    toPercent(Number(reads), Number(views)),
    toPageLabel(String(page)),
  ]);
  const counts = mergeSources(entrances);
  return [
    `直近 ${days} 日`,
    "",
    "記事",
    toTable(["閲覧", "人数", "読了", "読了率", "記事"], postRows),
    "",
    "流入元（訪問の最初のページで数える）",
    toTable(
      ["訪問", "流入元"],
      sumBySource(counts).map(([source, sessions]) => [String(sessions), source]),
    ),
    "",
    "最初に開いたページごとの流入元",
    toTable(
      ["訪問", "ページと流入元"],
      counts.map(({ page, source, sessions }) => [String(sessions), `${page} ← ${source}`]),
    ),
  ].join("\n");
}

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { days: { type: "string", default: DEFAULT_DAYS } } });
  const days = toDays(values.days);
  const since = new Date(Date.now() - days * DAY_MS);
  const output = await run(CF_PATH, ["d1", "raw", DATABASE_ID, "--batch", toBatch(since)]);
  const [posts, entrances]: (RawResult | undefined)[] = JSON.parse(output);
  if (!posts || !entrances) {
    throw new Error("cf d1 raw の結果に、2 つの集計がそろっていません");
  }
  console.log(formatReport(days, posts, entrances));
}

if (import.meta.main) {
  try {
    await main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
