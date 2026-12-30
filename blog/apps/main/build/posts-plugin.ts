import { join } from "node:path";
import type { Plugin } from "vite-plus";
import { toExcerpt } from "../src/posts/excerpt.ts";
import { toFirstImage } from "../src/posts/first-image.ts";
import { parseFrontmatter } from "../src/posts/frontmatter.ts";
import { toPostHtml } from "../src/posts/html.ts";
import { toDraftFrontmatter, toPostFrontmatter, type PostMetaSource } from "../src/posts/post.ts";

const DRAFTS_DIR = "/content/drafts/";

export function postsPlugin(): Plugin {
  let isBuild = false;
  return {
    name: "blog-posts",
    configResolved(config) {
      isBuild = config.command === "build";
    },
    configureServer(server) {
      server.watcher.add(join(server.config.root, "..", "..", "content"));
    },
    transform: {
      filter: { id: /\.md\?/ },
      handler(code, id) {
        const [file = "", query = ""] = id.split("?");
        if (!file.endsWith(".md")) return undefined;

        const name = file.slice(file.lastIndexOf("/") + 1);
        const isDraft = file.includes(DRAFTS_DIR);
        if (isDraft && isBuild) {
          throw new Error(`${name}: 下書きが本番のビルドに入ろうとしています`);
        }

        const params = new URLSearchParams(query);
        if (params.has("meta")) {
          const { fields, body } = parseFrontmatter(code);
          const meta: PostMetaSource = {
            ...(isDraft ? toDraftFrontmatter : toPostFrontmatter)(name, fields),
            excerpt: toExcerpt(body),
            image: toFirstImage(body),
          };
          return { code: `export default ${JSON.stringify(meta)};`, map: null, moduleType: "js" };
        }
        if (params.has("body")) {
          const html = toPostHtml(parseFrontmatter(code).body);
          return { code: `export default ${JSON.stringify(html)};`, map: null, moduleType: "js" };
        }
        return undefined;
      },
    },
  };
}
