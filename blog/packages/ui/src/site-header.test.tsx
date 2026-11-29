import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { SiteHeader } from "./site-header.tsx";

const props = {
  siteName: "みつぶろ",
  topHref: "/",
  darkMode: false,
  onDarkModeChange: () => {},
};

describe("SiteHeader", () => {
  test("サイト名をトップへのリンクにする", () => {
    const html = renderToStaticMarkup(<SiteHeader {...props} />);

    expect(html).toMatch(/<a href="\/"[^>]*>みつぶろ<\/a>/);
  });

  test("loading の間だけ、status に「読み込み中…」を出す", () => {
    const idle = renderToStaticMarkup(<SiteHeader {...props} />);
    const loading = renderToStaticMarkup(<SiteHeader {...props} loading />);

    expect(idle).toMatch(/<p role="status"[^>]*><\/p>/);
    expect(loading).toMatch(/<p role="status"[^>]*>読み込み中…<\/p>/);
  });

  test("ダークモードの切り替えボタンが、押すと何に切り替わるかを名前で伝える", () => {
    const light = renderToStaticMarkup(<SiteHeader {...props} />);
    const dark = renderToStaticMarkup(<SiteHeader {...props} darkMode />);

    expect(light).toMatch(/<button[^>]*aria-label="ダークモードに切り替え"/);
    expect(dark).toMatch(/<button[^>]*aria-label="ライトモードに切り替え"/);
  });
});
