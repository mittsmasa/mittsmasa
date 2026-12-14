import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vite-plus/test";

type ZedTask = { label: string; command: string; args?: string[] };

const tasksPath = join(import.meta.dirname, "..", "..", "..", "..", ".zed", "tasks.json");
const tasks: ZedTask[] = JSON.parse(readFileSync(tasksPath, "utf8"));

describe(".zed/tasks.json", () => {
  test("タスクを読めている", () => {
    expect(tasks).not.toEqual([]);
  });

  test.each(tasks)("$label は、シェルを起動しない", ({ command, args = [] }) => {
    const shells = [command, ...args].filter((word) => /^(.*\/)?(sh|bash|zsh)$|\.sh$/.test(word));

    expect(
      shells,
      "ロジックは blog/apps/main/scripts/ の TypeScript に書き、node で起動してください",
    ).toEqual([]);
  });

  test.each(tasks)("$label の引数に空白を入れない", ({ command, args = [] }) => {
    const split = [command, ...args].filter((word) => /\s/.test(word));

    expect(split, "Zed は引数をクォートせずにシェルへ渡すので、空白で分かれます").toEqual([]);
  });
});
