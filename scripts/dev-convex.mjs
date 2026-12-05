import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";

if (!existsSync(".env.local")) throw new Error("Run npm run setup first.");
const config = parseEnv(readFileSync(".env.local", "utf8"));
const backendKeys = [
  "CLERK_FRONTEND_API_URL",
  "CONVEX_TO_N8N_SECRET",
  "N8N_TO_CONVEX_SECRET",
  "N8N_WEBHOOK_URL",
  "BOARD_TIMEZONE",
  "ALLOW_DEMO_SEED",
];
for (const key of backendKeys) {
  if (!config[key]) throw new Error("Set " + key + " in .env.local first.");
}
const issuer = new URL(config.CLERK_FRONTEND_API_URL);
if (issuer.protocol !== "https:" || !issuer.hostname.endsWith(".clerk.accounts.dev") ||
    issuer.pathname !== "/" || issuer.search || issuer.hash || issuer.port || issuer.username || issuer.password) {
  throw new Error("CLERK_FRONTEND_API_URL must be https://your-instance.clerk.accounts.dev.");
}
// Clerk tokens use the origin as their issuer, without a trailing slash.
config.CLERK_FRONTEND_API_URL = issuer.origin;
if (config.CONVEX_DEPLOYMENT && !/^(local|anonymous):/.test(config.CONVEX_DEPLOYMENT)) {
  throw new Error("dev:convex only configures local deployments. Check CONVEX_DEPLOYMENT in .env.local.");
}

function convex(args, input) {
  const result = spawnSync(process.execPath, ["node_modules/convex/bin/main.js", ...args], {
    // On first use, initialize a standalone local backend without a Convex account.
    env: { ...process.env, CONVEX_AGENT_MODE: "anonymous" },
    stdio: input === undefined ? "inherit" : ["pipe", "inherit", "inherit"],
    input,
    shell: false,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

convex(["init"]);
const deployment = parseEnv(readFileSync(".env.local", "utf8"));
if (!/^(local|anonymous):/.test(deployment.CONVEX_DEPLOYMENT ?? "") ||
    !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(deployment.NEXT_PUBLIC_CONVEX_URL ?? "")) {
  throw new Error("Expected a local Convex deployment in .env.local. No backend settings were changed.");
}

// Send only this allowlist over stdin: no Clerk secret key or extra env file.
const settings = backendKeys.map(key => key + "=" + JSON.stringify(config[key])).join("\n");
convex(["env", "set", "--force", "--env-file", ".env.local"], settings);
convex(["dev", "--env-file", ".env.local"]);
