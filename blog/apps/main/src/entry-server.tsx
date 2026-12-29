import { StrictMode } from "react";
import { App } from "./app.tsx";
import { feedPath, robotsPath, sitemapPath } from "./paths.ts";
import { posts } from "./posts/index.ts";
import { renderPath, staticPaths } from "./routes.tsx";
import { renderFeed } from "./server/feed.ts";
import { renderDocument, type RenderedDocument } from "./server/render-document.ts";
import { renderRobots, renderSitemap } from "./server/sitemap.ts";

export { staticPaths };

export const staticFiles: Readonly<Record<string, string>> = {
  [feedPath]: renderFeed(posts),
  [sitemapPath]: renderSitemap(staticPaths),
  [robotsPath]: renderRobots(),
};

export async function renderToHtml(path: string): Promise<RenderedDocument> {
  if (renderPath(path) === undefined) {
    throw new Error(`${path}: 当たるページがありません`);
  }
  return renderDocument(
    <StrictMode>
      <App path={path} />
    </StrictMode>,
  );
}
