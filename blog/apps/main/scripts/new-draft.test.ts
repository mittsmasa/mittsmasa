import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { createDraft, pickDraftName, toLocalDate } from "./new-draft.ts";

const NOON = new Date(2026, 11, 14, 12);
const DRAFT_NAME = /^[a-z]+-[a-z]+$/;

describe("pickDraftName", () => {
  test.each([0, 0.5, 0.9999])(
    "乱数が %d でも、英小文字の 2 語をハイフンでつないだ名前を選ぶ",
    (random) => {
      expect(pickDraftName([], random)).toMatch(DRAFT_NAME);
    },
  );

  test("使われている名前は選ばない", () => {
    const used = pickDraftName([], 0);

    expect(pickDraftName([used], 0)).toMatch(DRAFT_NAME);
    expect(pickDraftName([used], 0)).not.toBe(used);
  });
});

describe("toLocalDate", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test("UTC ではまだ前日の朝でも、手元の時刻帯の日付にする", () => {
    vi.stubEnv("TZ", "Asia/Tokyo");

    expect(toLocalDate(new Date("2026-12-13T23:00:00Z"))).toBe("2026-12-14");
  });
});

describe("createDraft", () => {
  let contentDir: string;

  beforeEach(async () => {
    contentDir = await mkdtemp(join(tmpdir(), "new-draft-"));
    await mkdir(join(contentDir, "drafts"));
    await mkdir(join(contentDir, "posts"));
  });

  afterEach(async () => {
    await rm(contentDir, { recursive: true, force: true });
  });

  test("日付の入った frontmatter を持つ下書きを drafts に作る", async () => {
    const path = await createDraft(contentDir, NOON, 0);

    expect(dirname(path)).toBe(join(contentDir, "drafts"));
    expect(basename(path, ".md")).toMatch(DRAFT_NAME);
    expect(await readFile(path, "utf8")).toBe("---\ntitle: \ndate: 2026-12-14\n---\n\n");
  });

  test.each(["drafts", "posts"])("%s にある記事と重ならない名前で作る", async (dir) => {
    const taken = `${pickDraftName([], 0)}.md`;
    await writeFile(join(contentDir, dir, taken), "");

    const path = await createDraft(contentDir, NOON, 0);

    expect(basename(path)).not.toBe(taken);
  });
});
