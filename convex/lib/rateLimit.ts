import type { MutationCtx } from "../_generated/server";
import { fail } from "./domain";

// Buckets are keyed by verified identity and commit with the business write.
// Failed mutations roll quota back; ingress must limit rejected traffic too.
const policies = {
  writes: { capacity: 60, periodMs: 60_000 },
  requestMinute: { capacity: 5, periodMs: 60_000 },
  requestHour: { capacity: 30, periodMs: 3_600_000 },
  listingMinute: { capacity: 3, periodMs: 60_000 },
  listingHour: { capacity: 10, periodMs: 3_600_000 },
  accountSync: { capacity: 20, periodMs: 60_000 },
  notificationRead: { capacity: 60, periodMs: 60_000 },
  automation: { capacity: 300, periodMs: 60_000 },
} as const;
type Policy = keyof typeof policies;

export async function takeRateLimit(ctx: MutationCtx, identity: string, policy: Policy) {
  const { capacity, periodMs } = policies[policy];
  const key = policy + ":" + identity;
  const bucket = await ctx.db
    .query("rateLimits")
    .withIndex("by_key", (q) => q.eq("key", key))
    .unique();
  const now = Date.now();
  const elapsed = Math.max(0, now - (bucket?.updatedAt ?? now));
  const tokens = Math.min(capacity, (bucket?.tokens ?? capacity) + elapsed * capacity / periodMs);
  if (tokens < 1) {
    const retryAfter = Math.max(1, Math.ceil((1 - tokens) * periodMs / capacity / 1000));
    return { ok: false, retryAfter };
  }
  const values = { tokens: tokens - 1, updatedAt: now };
  if (bucket) await ctx.db.patch(bucket._id, values);
  else await ctx.db.insert("rateLimits", { key, ...values });
  return { ok: true, retryAfter: 0 };
}

export async function rateLimit(ctx: MutationCtx, identity: string, policy: Policy = "writes") {
  const result = await takeRateLimit(ctx, identity, policy);
  if (!result.ok) fail("Too many actions. Try again in " + result.retryAfter + " seconds.");
}
