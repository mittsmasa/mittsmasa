import { describe, expect, test } from "vite-plus/test";
import { assertSlug, insertImageLine, toImageUpload, toInsertTarget } from "./upload-image.ts";

const HELLO = new TextEncoder().encode("hello");

describe("toImageUpload", () => {
  test("キーは slug と中身の SHA-256 の先頭 12 桁で作り、/images/ を付けた Markdown を返す", () => {
    expect(toImageUpload("a-b", "/tmp/Screenshot 1.png", HELLO)).toEqual({
      key: "a-b/2cf24dba5fb0.png",
      contentType: "image/png",
      markdown: "![](/images/a-b/2cf24dba5fb0.png)",
    });
  });

  test("拡張子は小文字にそろえ、jpeg も image/jpeg として受ける", () => {
    expect(toImageUpload("a-b", "photo.JPEG", HELLO)).toMatchObject({
      key: "a-b/2cf24dba5fb0.jpeg",
      contentType: "image/jpeg",
    });
  });

  test("SVG は同じオリジンでスクリプトが動きうるので受けない", () => {
    expect(() => toImageUpload("a-b", "icon.svg", HELLO)).toThrow("icon.svg");
  });
});

describe("assertSlug", () => {
  test.each(["Bad Slug", "", "a/b", "日本語"])("%j は slug として受けない", (slug) => {
    expect(() => assertSlug(slug)).toThrow("slug");
  });

  test("英小文字と数字とハイフンだけの slug は受ける", () => {
    expect(() => assertSlug("hello-world-2")).not.toThrow();
  });
});

describe("insertImageLine", () => {
  const IMAGE = "![](/images/a-b/2cf24dba5fb0.png)";

  test("段落の間の空行で実行すると、空行を画像に置き換え、前後の段落とは空行で離す", () => {
    expect(insertImageLine("a\n\nb\n", 2, IMAGE)).toBe(`a\n\n${IMAGE}\n\nb\n`);
  });

  test("前後がすでに空行なら、空行を増やさない", () => {
    expect(insertImageLine("a\n\n\n\nb\n", 3, IMAGE)).toBe(`a\n\n${IMAGE}\n\nb\n`);
  });

  test("row は 1 始まりで、1 行目が空行なら 1 行目を置き換える", () => {
    expect(insertImageLine("\nb\n", 1, IMAGE)).toBe(`${IMAGE}\n\nb\n`);
  });

  test("カーソル行に文字があれば、空行を挟んで次の行に画像を足す", () => {
    expect(insertImageLine("a\nb\n", 1, IMAGE)).toBe(`a\n\n${IMAGE}\n\nb\n`);
  });

  test("row がファイルの行数を越えたら、空行を挟んで末尾に足す", () => {
    expect(insertImageLine("a\n", 5, IMAGE)).toBe(`a\n\n${IMAGE}\n`);
  });

  test("空のファイルには画像の行だけを入れる", () => {
    expect(insertImageLine("", 1, IMAGE)).toBe(IMAGE);
  });

  test("末尾に改行が無いファイルには、改行を足さない", () => {
    expect(insertImageLine("a", 1, IMAGE)).toBe(`a\n\n${IMAGE}`);
  });
});

describe("toInsertTarget", () => {
  test("--into と --row が無ければ挿入しない", () => {
    expect(toInsertTarget(undefined, undefined)).toBeUndefined();
  });

  test("--into と --row がそろえば、行を数値にして返す", () => {
    expect(toInsertTarget("post.md", "12")).toEqual({ path: "post.md", row: 12 });
  });

  test.each([
    ["post.md", undefined],
    [undefined, "1"],
  ])("--into %j と --row %j の片方だけでは受けない", (into, row) => {
    expect(() => toInsertTarget(into, row)).toThrow("両方");
  });

  test.each(["0", "-1", "1.5", "abc", ""])("--row %j は受けない", (row) => {
    expect(() => toInsertTarget("post.md", row)).toThrow("--row");
  });
});
