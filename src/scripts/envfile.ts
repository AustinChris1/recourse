import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { parse } from "dotenv";

// Reads and updates .env in place, creating it from .env.example on first use.
export function envPath(): string {
  if (!existsSync(".env") && existsSync(".env.example")) copyFileSync(".env.example", ".env");
  return ".env";
}

export function readEnv(): Record<string, string> {
  return parse(readFileSync(envPath(), "utf8"));
}

export function setEnv(values: Record<string, string>): void {
  const path = envPath();
  let text = readFileSync(path, "utf8");
  for (const [k, v] of Object.entries(values)) {
    const line = `${k}=${v}`;
    const re = new RegExp(`^#?\\s*${k}=.*$`, "m");
    text = re.test(text) ? text.replace(re, line) : `${text.trimEnd()}\n${line}\n`;
  }
  writeFileSync(path, text);
}
