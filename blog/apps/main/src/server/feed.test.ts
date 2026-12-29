import { describe, expect, test } from "vite-plus/test";
import { SITE_ORIGIN } from "../pages/site.ts";
import { renderFeed } from "./feed.ts";

const post = { slug: "a", title: "A & B", date: "2026-11-22", excerpt: "1 < 2" };

describe("renderFeed", () => {
  test("記事の題と絶対 URL を出し、XML の記号をエスケープする", () => {
    const feed = renderFeed([post]);

    expect(feed).toContain("<title>A &amp; B</title>");
    expect(feed).toContain(`<link>${SITE_ORIGIN}/posts/a/</link>`);
    expect(feed).toContain(`<guid>${SITE_ORIGIN}/posts/a/</guid>`);
  });

  test("抜粋は、HTML として読まれても元の文字に戻る形で出す", () => {
    expect(renderFeed([post])).toContain("<description>1 &amp;lt; 2</description>");
  });

  test("公開日は、日本時間の 0 時として出す", () => {
    expect(renderFeed([post])).toContain("<pubDate>Sat, 21 Nov 2026 15:00:00 GMT</pubDate>");
  });

  test("記事が 0 件でも、サイトの情報だけのフィードになる", () => {
    const feed = renderFeed([]);

    expect(feed).toContain("<title>みつぶろ</title>");
    expect(feed).not.toContain("<item>");
  });
});
