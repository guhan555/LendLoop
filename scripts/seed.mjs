import { spawnSync } from "node:child_process";

process.loadEnvFile(".env.local");
const { CLERK_SECRET_KEY, NEXT_PUBLIC_CONVEX_URL } = process.env;
if (!CLERK_SECRET_KEY?.startsWith("sk_test_")) {
  throw new Error("Set a Clerk development secret key in .env.local.");
}
if (process.env.ALLOW_DEMO_SEED !== "true") {
  throw new Error("Set ALLOW_DEMO_SEED=true in .env.local, then restart npm run dev:convex.");
}
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(NEXT_PUBLIC_CONVEX_URL ?? "")) {
  throw new Error("The demo seed only supports a local Convex deployment.");
}
try {
  const response = await fetch(NEXT_PUBLIC_CONVEX_URL + "/version", { signal: AbortSignal.timeout(3000) });
  if (!response.ok) throw new Error("Backend is not ready.");
} catch {
  throw new Error("Start npm run dev:convex before seeding.");
}

async function clerkRequest(path, body) {
  const response = await fetch("https://api.clerk.com/v1" + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + CLERK_SECRET_KEY,
      "Content-Type": "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(15000),
  });
  const data = await response.json();
  if (!response.ok) {
    // Show validation details, never headers, request bodies or the secret key.
    const details = (data.errors ?? []).map(error => {
      const field = error.meta?.param_name;
      return [error.code, field, error.long_message || error.message].filter(Boolean).join(": ");
    }).join("\n");
    throw new Error("Clerk " + (body ? "POST" : "GET") + " /users failed: HTTP " + response.status +
      (details ? "\n" + details : "") +
      "\nThe demo requires email sign-in with verification codes enabled in your Clerk development app.");
  }
  return data;
}

const accounts = ["admin", "lender", "borrower"];
const clerkIds = {};
for (const account of accounts) {
  const externalId = "lendloop-demo-" + account;
  const email = account + "+clerk_test@example.com";
  const matches = await clerkRequest("/users?external_id=" + encodeURIComponent(externalId));
  let user = (Array.isArray(matches) ? matches : matches.data).find(user => user.external_id === externalId);
  if (!user) {
    // Keep names in Convex: Clerk rejects name fields when they are disabled.
    user = await clerkRequest("/users", {
      external_id: externalId,
      email_address: [email],
      skip_password_requirement: true,
    });
  }
  clerkIds[account] = user.id;
  console.log(account + ": " + email);
}

const result = spawnSync(process.execPath, [
  "node_modules/convex/bin/main.js", "run", "seed:run",
  JSON.stringify({ clerkIds }), "--env-file", ".env.local",
], { stdio: "inherit", shell: false });
if (result.status !== 0) {
  throw new Error("Convex seeding failed. Clerk demo accounts can be reused on retry.");
}
console.log("Demo accounts and tools are ready. Use code 424242 for these development emails.");
