import { describe, expect, test } from "vite-plus/test";
import { parseCookies } from "./cookie.ts";

describe("parseCookies", () => {
  test("名前と値の組を、前後の空白を外して読む", () => {
    expect(parseCookies("a=1; b=two ;c= 3")).toEqual(
      new Map([
        ["a", "1"],
        ["b", "two"],
        ["c", "3"],
      ]),
    );
  });

  test("値をデコードし、デコードできない値はそのまま返す", () => {
    expect(parseCookies("a=%E3%81%82; b=%E0").get("a")).toBe("あ");
    expect(parseCookies("b=%E0").get("b")).toBe("%E0");
  });

  test("同じ名前が並んだら最初の値を使う", () => {
    expect(parseCookies("a=1; a=2").get("a")).toBe("1");
  });

  test("= の無い断片と空の名前は読み飛ばす", () => {
    expect(parseCookies("flag; =x; a=1")).toEqual(new Map([["a", "1"]]));
  });
});
