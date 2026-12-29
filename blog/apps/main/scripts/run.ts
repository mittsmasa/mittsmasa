import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

export const CF_PATH = fileURLToPath(new URL("../node_modules/.bin/cf", import.meta.url));

export function run(command: string, args: string[], input = ""): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["pipe", "pipe", "inherit"] });
    let stdout = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve(stdout);
      } else {
        reject(new Error(`${command} が終了コード ${code} で終わりました`));
      }
    });
    child.stdin.end(input);
  });
}
