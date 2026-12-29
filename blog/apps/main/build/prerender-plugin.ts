import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { Plugin } from "vite-plus";

const HEAD_PLACEHOLDER = "<!--app-head-->";
const BODY_PLACEHOLDER = "<!--app-html-->";
const PRERENDER_ENVIRONMENT = "prerender";
const SERVER_ENTRY = "entry-server";

type RenderedDocument = { head: string; body: string };

type EntryServer = {
  renderToHtml: (path: string) => Promise<RenderedDocument>;
  staticPaths: readonly string[];
  staticFiles: Readonly<Record<string, string>>;
};

type PrerenderedPage = {
  file: string;
  html: string;
};

export function toPrerenderedPage(
  template: string,
  path: string,
  { head, body }: RenderedDocument,
): PrerenderedPage {
  for (const placeholder of [HEAD_PLACEHOLDER, BODY_PLACEHOLDER]) {
    if (!template.includes(placeholder)) {
      throw new Error(`index.html に ${placeholder} がありません`);
    }
  }
  if (!head.includes("<title>")) {
    throw new Error(`${path}: <title> がありません`);
  }
  return {
    file: join(path === "/" ? "" : path.slice(1), "index.html"),
    html: template.replace(HEAD_PLACEHOLDER, () => head).replace(BODY_PLACEHOLDER, () => body),
  };
}

export function prerenderPlugin(): Plugin {
  return {
    name: "blog-prerender",
    config() {
      return {
        environments: {
          [PRERENDER_ENVIRONMENT]: {
            consumer: "server",
            build: {
              outDir: "dist/prerender",
              emptyOutDir: true,
              rollupOptions: { input: { [SERVER_ENTRY]: "src/entry-server.tsx" } },
            },
          },
        },
      };
    },
    buildApp: {
      order: "post",
      async handler(builder) {
        const prerender = builder.environments[PRERENDER_ENVIRONMENT];
        const client = builder.environments.client;
        if (!prerender || !client) {
          throw new Error(`${PRERENDER_ENVIRONMENT} か client の environment がありません`);
        }
        await builder.build(prerender);

        const serverDir = resolve(builder.config.root, prerender.config.build.outDir);
        const clientDir = resolve(builder.config.root, client.config.build.outDir);
        const { renderToHtml, staticPaths, staticFiles }: EntryServer = await import(
          pathToFileURL(join(serverDir, `${SERVER_ENTRY}.js`)).href
        );
        const template = await readFile(join(clientDir, "index.html"), "utf8");

        for (const path of staticPaths) {
          const rendered = await renderToHtml(path).catch((error) => {
            throw new Error(`${path}: 描画できませんでした`, { cause: error });
          });
          const page = toPrerenderedPage(template, path, rendered);
          const file = join(clientDir, page.file);
          await mkdir(dirname(file), { recursive: true });
          await writeFile(file, page.html);
        }
        for (const [path, content] of Object.entries(staticFiles)) {
          await writeFile(join(clientDir, path), content);
        }
        await rm(serverDir, { recursive: true, force: true });
      },
    },
  };
}
