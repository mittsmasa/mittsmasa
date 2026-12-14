import { spawn } from "node:child_process";
import { readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { slugOf } from "../src/posts/post.ts";

const ADJECTIVES =
  "quiet sleepy brave gentle lucky misty sunny windy fuzzy shy calm bold tiny wild hazy snowy rusty silver golden humble clever curious dusty fancy jolly lazy mellow nimble proud swift".split(
    " ",
  );
const NOUNS =
  "river forest cloud otter falcon lantern pebble meadow comet harbor maple willow ember breeze sparrow island canyon tiger panda kettle teapot violin pickle mango walnut biscuit noodle compass rocket".split(
    " ",
  );
const DRAFT_NAMES = ADJECTIVES.flatMap((adjective) => NOUNS.map((noun) => `${adjective}-${noun}`));

export function pickDraftName(usedNames: readonly string[], random: number): string {
  const freeNames = DRAFT_NAMES.filter((name) => !usedNames.includes(name));
  const name = freeNames[Math.floor(random * freeNames.length)];
  if (name === undefined) {
    throw new Error("空いている名前が見つかりませんでした");
  }
  return name;
}

export function toLocalDate(now: Date): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export async function createDraft(contentDir: string, now: Date, random: number): Promise<string> {
  const draftsDir = join(contentDir, "drafts");
  const files = [...(await readdir(draftsDir)), ...(await readdir(join(contentDir, "posts")))];
  const path = join(draftsDir, `${pickDraftName(files.map(slugOf), random)}.md`);
  await writeFile(path, `---\ntitle: \ndate: ${toLocalDate(now)}\n---\n\n`, { flag: "wx" });
  return path;
}

if (import.meta.main) {
  try {
    const contentDir = join(import.meta.dirname, "..", "..", "..", "content");
    const path = await createDraft(contentDir, new Date(), Math.random());
    spawn("open", ["-a", "Zed", path], { stdio: "inherit" }).on("exit", (code) => {
      process.exitCode = code ?? 1;
    });
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
