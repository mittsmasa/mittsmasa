import { describe, expect, test } from "vite-plus/test";
import { toFirstImage } from "./first-image.ts";

describe("toFirstImage", () => {
  test("本文で最初に出る画像の URL を返す", () => {
    expect(toFirstImage("本文\n\n![](/images/a.jpg)\n\n![](/images/b.jpg)")).toBe("/images/a.jpg");
  });

  test("リンクや引用の中の画像も見つける", () => {
    expect(toFirstImage("> [![](/images/a.jpg)](https://example.com/)")).toBe("/images/a.jpg");
  });

  test("コードの中に書いた画像の記法は数えない", () => {
    expect(toFirstImage("```md\n![](/images/a.jpg)\n```")).toBeUndefined();
  });

  test("画像が無ければ undefined を返す", () => {
    expect(toFirstImage("本文")).toBeUndefined();
  });
});
