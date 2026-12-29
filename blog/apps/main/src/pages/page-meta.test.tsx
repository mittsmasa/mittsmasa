import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { PageMeta } from "./page-meta.tsx";
import { SITE_ORIGIN } from "./site.ts";

describe("PageMeta", () => {
  test("記事の題、説明文、絶対 URL、公開日を出す", () => {
    const html = renderToStaticMarkup(
      <PageMeta title="題" description="説明" path="/posts/a/" publishedOn="2026-11-22" />,
    );

    expect(html).toContain("<title>題 | みつぶろ</title>");
    expect(html).toContain('<meta name="description" content="説明"/>');
    expect(html).toContain('<meta property="og:description" content="説明"/>');
    expect(html).toContain('<meta property="og:title" content="題"/>');
    expect(html).toContain('<meta property="og:type" content="article"/>');
    expect(html).toContain('<meta property="article:published_time" content="2026-11-22"/>');
    expect(html).toContain(`<link rel="canonical" href="${SITE_ORIGIN}/posts/a/"/>`);
    expect(html).toContain(`<meta property="og:url" content="${SITE_ORIGIN}/posts/a/"/>`);
  });

  test("公開日が無いページは website にし、サイト名は題に重ねない", () => {
    const html = renderToStaticMarkup(<PageMeta title="みつぶろ" description="説明" path="/" />);

    expect(html).toContain("<title>みつぶろ</title>");
    expect(html).toContain('<meta property="og:type" content="website"/>');
    expect(html).not.toContain("article:published_time");
  });

  test("画像は絶対 URL にして、大きいカードで出す", () => {
    const html = renderToStaticMarkup(
      <PageMeta title="題" description="" path="/posts/a/" image="/images/a.jpg" />,
    );

    expect(html).toContain(`<meta property="og:image" content="${SITE_ORIGIN}/images/a.jpg"/>`);
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image"/>');
  });

  test("説明文と画像が無ければ、空のタグを出さない", () => {
    const html = renderToStaticMarkup(<PageMeta title="題" description="" path="/posts/a/" />);

    expect(html).not.toContain("description");
    expect(html).not.toContain("og:image");
    expect(html).toContain('<meta name="twitter:card" content="summary"/>');
  });
});
