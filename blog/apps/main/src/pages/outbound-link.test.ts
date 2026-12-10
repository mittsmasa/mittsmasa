import { describe, expect, test } from "vite-plus/test";
import { outboundLink } from "./outbound-link.ts";

const page = "https://blog.example/posts/hello/";

describe("outboundLink", () => {
  test("サイト外へのリンクは、ドメインと、クエリとハッシュを外した URL を返す", () => {
    expect(outboundLink("https://docs.example/guide/?ref=blog#intro", page)).toEqual({
      link_domain: "docs.example",
      link_url: "https://docs.example/guide/",
    });
  });

  test.each([
    ["サイト内の絶対 URL", "https://blog.example/posts/other/"],
    ["サイト内の相対パス", "../other/"],
    ["ページ内の見出し", "#section"],
    ["メールアドレス", "mailto:someone@example.com"],
    ["URL として読めない値", "https://"],
  ])("%s は外部リンクとして扱わない", (_, href) => {
    expect(outboundLink(href, page)).toBeUndefined();
  });
});
