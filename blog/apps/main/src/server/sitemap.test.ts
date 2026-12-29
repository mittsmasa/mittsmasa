import { describe, expect, test } from "vite-plus/test";
import { SITE_ORIGIN } from "../pages/site.ts";
import { renderRobots, renderSitemap } from "./sitemap.ts";

describe("renderSitemap", () => {
  test("渡したパスを、どれも絶対 URL で出す", () => {
    const sitemap = renderSitemap(["/", "/posts/a/"]);

    expect([...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)].map((match) => match[1])).toEqual([
      `${SITE_ORIGIN}/`,
      `${SITE_ORIGIN}/posts/a/`,
    ]);
  });
});

describe("renderRobots", () => {
  test("サイトマップの場所を絶対 URL で伝える", () => {
    expect(renderRobots()).toContain(`Sitemap: ${SITE_ORIGIN}/sitemap.xml`);
  });
});
