import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { NotFoundPage } from "./not-found-page.tsx";

describe("NotFoundPage", () => {
  test("見つからない理由を伝え、すべての記事とトップへの道を出す", () => {
    const html = renderToStaticMarkup(<NotFoundPage />);

    expect(html).toContain("記事が移動したか、URL が間違っている可能性があります。");
    expect(html).toMatch(/<a href="\/posts\/"[^>]*>すべての記事<\/a>/);
    expect(html).toMatch(/<a href="\/"[^>]*>トップへ<\/a>/);
  });
});
