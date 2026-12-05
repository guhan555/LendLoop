import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";

process.loadEnvFile(".env.local");
const site = new URL(process.env.NEXT_PUBLIC_CONVEX_SITE_URL || "http://127.0.0.1:3211");
if (!["localhost", "127.0.0.1"].includes(site.hostname)) {
  throw new Error("This importer only supports the local Convex deployment.");
}
const inboundSecret = process.env.CONVEX_TO_N8N_SECRET;
const outboundSecret = process.env.N8N_TO_CONVEX_SECRET;
if (!inboundSecret || !outboundSecret) throw new Error("Run npm run setup first.");

function n8n(...args) {
  const result = spawnSync("docker", ["compose", "--env-file", ".env.local", "exec", "-T", "-u", "node", "n8n", "n8n", ...args], {
    stdio: "inherit",
    shell: false,
  });
  if (result.status !== 0) throw new Error("n8n import failed. Confirm the container is already running.");
}

mkdirSync(".local/workflows", { recursive: true });
for (const filename of readdirSync("n8n/workflows").filter(name => name.endsWith(".json"))) {
  const source = readFileSync("n8n/workflows/" + filename, "utf8");
  const workflow = JSON.parse(source.replaceAll("http://host.docker.internal:3211", "http://host.docker.internal:" + site.port));
  workflow.settings.timezone = process.env.BOARD_TIMEZONE || "Asia/Kolkata";
  writeFileSync(".local/workflows/" + filename, JSON.stringify(workflow, null, 2));
}
const credentials = [
  { id: "lendloop-inbound", name: "LendLoop inbound HMAC", type: "crypto", data: { hmacSecret: inboundSecret } },
  { id: "lendloop-outbound", name: "LendLoop outbound HMAC", type: "crypto", data: { hmacSecret: outboundSecret } },
];
const credentialFile = ".local/credentials.json";
writeFileSync(credentialFile, JSON.stringify(credentials), { mode: 0o600 });
try {
  n8n("import:credentials", "--input=/bootstrap/credentials.json");
  n8n("import:workflow", "--separate", "--input=/bootstrap/workflows");
  for (const id of ["lendloop-errors", "lendloop-requests", "lendloop-reminders"]) {
    n8n("publish:workflow", "--id=" + id);
  }
} finally {
  unlinkSync(credentialFile);
}
console.log("Workflows imported. Restart n8n yourself: docker compose --env-file .env.local restart n8n");
