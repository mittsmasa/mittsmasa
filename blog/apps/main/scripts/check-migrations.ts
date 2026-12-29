import { execFile } from "node:child_process";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

const appDir = join(import.meta.dirname, "..");

async function readDatabaseId(): Promise<string> {
  const { default: config } = await import("../cloudflare.config.ts");
  const { id } = config({ mode: "production", isPreview: false }).worker.env.DB;
  if (id === undefined) {
    throw new Error("cloudflare.config.ts の DB に id がありません");
  }
  return id;
}

export function toAppliedNames(stdout: string): string[] {
  const statements: { results: { name: string }[] }[] = JSON.parse(stdout);
  return statements.flatMap(({ results }) => results.map(({ name }) => name));
}

export function findPending(files: readonly string[], applied: readonly string[]): string[] {
  return files.filter((file) => file.endsWith(".sql") && !applied.includes(file)).toSorted();
}

async function queryAppliedNames(databaseId: string): Promise<string[]> {
  const cf = join(appDir, "node_modules", ".bin", "cf");
  const sql = "SELECT name FROM d1_migrations";
  try {
    const { stdout } = await promisify(execFile)(cf, ["d1", "query", databaseId, "--sql", sql]);
    return toAppliedNames(stdout);
  } catch (error) {
    throw new Error(
      "本番の D1 から適用済みのマイグレーションを読めませんでした。CLOUDFLARE_API_TOKEN に D1 の読み取り権限があるか確かめてください",
      { cause: error },
    );
  }
}

async function main(): Promise<void> {
  const databaseId = await readDatabaseId();
  const files = await readdir(join(appDir, "migrations"));
  const pending = findPending(files, await queryAppliedNames(databaseId));
  if (pending.length > 0) {
    throw new Error(
      `本番の D1 に未適用のマイグレーションがあります: ${pending.join(", ")}\n適用の手順は blog/content/README.md の「D1 のマイグレーションを適用する」にあります`,
    );
  }
  console.log("未適用のマイグレーションはありません");
}

if (import.meta.main) {
  try {
    await main();
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  }
}
