import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

if (!existsSync(".env.local")) {
  writeFileSync(".env.local", readFileSync(".env.example"), { mode: 0o600 });
}
process.loadEnvFile(".env.local");
let content = readFileSync(".env.local", "utf8");
for (const key of ["CONVEX_TO_N8N_SECRET", "N8N_TO_CONVEX_SECRET", "N8N_ENCRYPTION_KEY"]) {
  if (process.env[key]) continue;
  const secret = randomBytes(32).toString("hex");
  const line = new RegExp("^" + key + "=.*$", "m");
  content = line.test(content) ? content.replace(line, key + "=" + secret) : content + "\n" + key + "=" + secret;
  process.env[key] = secret;
}
writeFileSync(".env.local", content, { mode: 0o600 });
mkdirSync(".local", { recursive: true });
console.log("Configuration ready. Edit .env.local, then run npm run dev:convex in a separate terminal.");
