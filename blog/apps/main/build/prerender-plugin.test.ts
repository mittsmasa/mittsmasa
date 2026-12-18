import { describe, expect, test } from "vite-plus/test";
import { toPrerenderedPage } from "./prerender-plugin.ts";

const TEMPLATE = "<html><head><!--app-head--></head><body><!--app-html--></body></html>";
const RENDERED = { head: "<title>記事</title>", body: "<main>本文</main>" };

describe("toPrerenderedPage", () => {
  test("テンプレートの head と body に描画結果を入れる", () => {
    expect(toPrerenderedPage(TEMPLATE, "/", RENDERED).html).toBe(
      "<html><head><title>記事</title></head><body><main>本文</main></body></html>",
    );
  });

  test("/ はルートの index.html に、ほかのパスはそのディレクトリの index.html に書く", () => {
    expect(toPrerenderedPage(TEMPLATE, "/", RENDERED).file).toBe("index.html");
    expect(toPrerenderedPage(TEMPLATE, "/posts/hello/", RENDERED).file).toBe(
      "posts/hello/index.html",
    );
  });

  test("描画結果に $& のような置換パターンがあっても、そのまま入れる", () => {
    const { html } = toPrerenderedPage(TEMPLATE, "/", {
      head: "<title>$&</title>",
      body: "$'",
    });
    expect(html).toBe("<html><head><title>$&</title></head><body>$'</body></html>");
  });

  test.each(["<!--app-head-->", "<!--app-html-->"])(
    "テンプレートに %s が無ければ例外にする",
    (placeholder) => {
      expect(() => toPrerenderedPage(TEMPLATE.replace(placeholder, ""), "/", RENDERED)).toThrow(
        placeholder,
      );
    },
  );

  test("head に <title> が無いページは、パスを添えて例外にする", () => {
    expect(() =>
      toPrerenderedPage(TEMPLATE, "/posts/hello/", { head: "", body: "<main></main>" }),
    ).toThrow("/posts/hello/: <title> がありません");
  });
});
