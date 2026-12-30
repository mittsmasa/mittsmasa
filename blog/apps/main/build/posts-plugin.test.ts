import { cp, mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "vite-plus";
import { afterEach, beforeEach, describe, expect, test } from "vite-plus/test";
import { postsPlugin } from "./posts-plugin.ts";

const POSTS_SOURCE = join(import.meta.dirname, "..", "src", "posts");

let blogDir: string;

beforeEach(async () => {
  blogDir = await realpath(await mkdtemp(join(tmpdir(), "blog-posts-plugin-")));
  await cp(POSTS_SOURCE, join(blogDir, "apps", "main", "src", "posts"), { recursive: true });
  for (const dir of ["posts", "drafts"]) {
    await mkdir(join(blogDir, "content", dir), { recursive: true });
  }
  await writeFile(
    join(blogDir, "content", "posts", "published.md"),
    "---\ntitle: 公開した題\ndate: 2026-12-01\n---\n\n公開した本文\n",
  );
  await writeFile(
    join(blogDir, "content", "drafts", "sleepy-otter.md"),
    "---\ntitle: 下書きの題\ndate: 2026-12-30\n---\n\n下書きの本文\n",
  );
});

afterEach(async () => {
  await rm(blogDir, { recursive: true, force: true });
});

async function buildPosts({ dev }: { dev: boolean }): Promise<string> {
  const result = await build({
    configFile: false,
    root: join(blogDir, "apps", "main"),
    logLevel: "silent",
    plugins: [postsPlugin()],
    define: { "import.meta.env.DEV": JSON.stringify(dev) },
    build: { ssr: "src/posts/index.ts", write: false, minify: false },
  });
  return JSON.stringify(result);
}

describe("記事を本番用にビルドする", () => {
  test("公開する記事だけが入り、下書きは題も本文もファイル名も入らない", async () => {
    const output = await buildPosts({ dev: false });

    expect(output).toContain("公開した題");
    expect(output).toContain("公開した本文");
    expect(output).not.toContain("下書きの");
    expect(output).not.toContain("sleepy-otter");
  });

  test("開発用の設定のままビルドすると、下書きの名前を添えて止まる", async () => {
    await expect(buildPosts({ dev: true })).rejects.toThrow(
      "sleepy-otter.md: 下書きが本番のビルドに",
    );
  });
});
