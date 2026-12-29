import { describe, expect, test } from "vite-plus/test";
import { findPending, toAppliedNames } from "./check-migrations.ts";

describe("toAppliedNames", () => {
  test("cf d1 query の出力から、適用済みのファイル名を取り出す", () => {
    const stdout = JSON.stringify([
      { success: true, meta: {}, results: [{ name: "0001_a.sql" }, { name: "0002_b.sql" }] },
    ]);

    expect(toAppliedNames(stdout)).toEqual(["0001_a.sql", "0002_b.sql"]);
  });
});

describe("findPending", () => {
  test("適用済みに無い SQL を、番号の順に返す", () => {
    expect(findPending(["0003_c.sql", "0001_a.sql", "0002_b.sql"], ["0001_a.sql"])).toEqual([
      "0002_b.sql",
      "0003_c.sql",
    ]);
  });

  test("すべて適用済みなら、空を返す", () => {
    expect(findPending(["0001_a.sql"], ["0001_a.sql"])).toEqual([]);
  });

  test("SQL 以外のファイルは数えない", () => {
    expect(findPending(["README.md"], [])).toEqual([]);
  });
});
