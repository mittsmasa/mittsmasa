import { describe, expect, test } from "vite-plus/test";
import { countCharacters } from "./count-characters.ts";
import { toPostHtml } from "./html.ts";

describe("countCharacters", () => {
  test.each([
    ["句読点も 1 文字に数える", "本文です。", 5],
    ["空白と改行は数えない", "あ い\nう\n\nえ　お", 5],
    ["見出し、強調、箇条書きの記号は数えない", "## 見出し\n\n**強い**\n\n- 項目", 7],
    ["リンクは表示する文字だけを数える", "[公式](https://example.com)", 2],
    ["本文に直接書いた URL は数えない", "参照 https://example.com/a?b=1&c=2 です", 4],
    ["URL に空白なしで続く文章は数える", "詳細はhttps://example.com/aを見てください。", 11],
    ["HTML のコメントは、中のタグも含めて数えない", "前\n\n<!-- <b>メモ</b> -->\n\n後", 2],
    ["画像は説明も含めて数えない", "前\n\n![写真の説明](/images/a.png)\n\n後", 2],
    ["コードの中身は、URL も含めて数える", "`https://a.b`", 11],
    ["HTML で特別な意味を持つ記号も 1 文字に数える", "A & B < C", 5],
    ["組み合わせの絵文字も 1 文字に数える", "家族👨‍👩‍👧", 3],
    ["本文が空なら 0 になる", "", 0],
  ])("%s", (_, markdown, expected) => {
    expect(countCharacters(toPostHtml(markdown))).toBe(expected);
  });
});
