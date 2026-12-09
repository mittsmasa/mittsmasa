import { describe, expect, test } from "vite-plus/test";
import { withoutQuery } from "./url.ts";

describe("withoutQuery", () => {
  test("クエリとハッシュを外し、オリジンとパスだけを残す", () => {
    expect(withoutQuery("https://example.com/search?q=mail%40example.com#top")).toBe(
      "https://example.com/search",
    );
  });

  test("空文字と URL として読めない値は null にする", () => {
    expect(withoutQuery("")).toBeNull();
    expect(withoutQuery("not a url")).toBeNull();
  });
});
