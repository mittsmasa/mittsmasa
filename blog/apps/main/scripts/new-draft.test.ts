import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { createDraft, pickDraftName, toLocalDate } from "./new-draft.ts";

describe("pickDraftName", () => {
  test("形容詞と名詞をハイフンでつないだ名前を選ぶ", () => {
    expect(pickDraftName([], 0)).toBe("quiet-river");
    expect(pickDraftName([], 0.9999)).toBe("swift-rocket");
  });

  test("使われている名前は選ばない", () => {
    expect(pickDraftName(["quiet-river"], 0)).toBe("quiet-forest");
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
    const path = await createDraft(contentDir, new Date(2026, 11, 14, 12), 0);

    expect(path).toBe(join(contentDir, "drafts", "quiet-river.md"));
    expect(await readFile(path, "utf8")).toBe("---\ntitle: \ndate: 2026-12-14\n---\n\n");
  });

  test("すでにある下書きと重ならない名前で作る", async () => {
    await createDraft(contentDir, new Date(2026, 11, 14, 12), 0);
    const second = await createDraft(contentDir, new Date(2026, 11, 14, 12), 0);

    expect(second).toBe(join(contentDir, "drafts", "quiet-forest.md"));
  });
});
