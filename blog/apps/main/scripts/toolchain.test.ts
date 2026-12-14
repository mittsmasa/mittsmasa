import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vite-plus/test";

const blogDir = join(import.meta.dirname, "..", "..", "..");
const workspaceYaml = readFileSync(join(blogDir, "pnpm-workspace.yaml"), "utf8");

type Manifest = Partial<
  Record<"dependencies" | "devDependencies" | "peerDependencies", Record<string, string>>
>;

function readManifest(path: string): Manifest {
  return JSON.parse(readFileSync(join(blogDir, path), "utf8"));
}

function yamlSection(name: string): Record<string, string> {
  const lines = workspaceYaml.split("\n");
  const start = lines.indexOf(`${name}:`);
  if (start === -1) throw new Error(`pnpm-workspace.yaml に ${name} がありません`);
  const entries: Record<string, string> = {};
  for (const line of lines.slice(start + 1)) {
    if (line.trim() === "") continue;
    if (!line.startsWith(" ")) break;
    const entry = /^ {2}"?([^":]+)"?: "?([^"]+)"?$/.exec(line);
    if (!entry?.[1] || !entry[2]) {
      throw new Error(`pnpm-workspace.yaml の ${name} に読めない行があります: ${line}`);
    }
    entries[entry[1]] = entry[2];
  }
  return entries;
}

const manifestPaths = [
  "package.json",
  ...globSync("{apps,packages}/*/package.json", { cwd: blogDir }),
];

describe("catalog", () => {
  const catalog = yamlSection("catalog");

  test("catalog と、すべての workspace の package.json を読めている", () => {
    expect(Object.keys(catalog)).toEqual(expect.arrayContaining(["react", "@pandacss/dev"]));
    expect(manifestPaths).toEqual(
      expect.arrayContaining(["apps/main/package.json", "packages/ui/package.json"]),
    );
  });

  test.each(manifestPaths)("%s は、catalog にある依存を catalog: で書く", (path) => {
    const { dependencies, devDependencies, peerDependencies } = readManifest(path);
    const pinned = [dependencies, devDependencies, peerDependencies]
      .flatMap((group) => Object.entries(group ?? {}))
      .filter(([name, version]) => name in catalog && version !== "catalog:")
      .map(([name, version]) => `${name}: ${version}`);

    expect(pinned, `blog/${path} の版を "catalog:" に直してください`).toEqual([]);
  });
});

describe("vite-plus の overrides", () => {
  const overrides = yamlSection("overrides");
  const bundled = readManifest("node_modules/vite-plus/package.json").dependencies ?? {};

  test.each(["vite", "vitest"])("%s は、vite-plus が同梱する版と同じにする", (name) => {
    const expected = bundled[name];
    expect(expected).toBeTruthy();
    expect(
      overrides[`${name}@*`],
      `blog/pnpm-workspace.yaml の overrides の "${name}@*" を "${expected}" に直してください`,
    ).toBe(expected);
  });
});
