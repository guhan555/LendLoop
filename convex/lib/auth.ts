import type { QueryCtx, MutationCtx } from "../_generated/server";
import { fail } from "./domain";
export async function current(ctx: QueryCtx | MutationCtx) {
  const i = await ctx.auth.getUserIdentity();
  if (!i) fail("Please sign in.");
  const u = await ctx.db
    .query("users")
    .withIndex("by_token", (q) => q.eq("tokenIdentifier", i.tokenIdentifier))
    .unique();
  if (!u) fail("Your account is being prepared. Refresh the page.");
  return u;
}
export async function admin(ctx: QueryCtx | MutationCtx) {
  const u = await current(ctx);
  if (u.role !== "admin") fail("Administrator access required.");
  return u;
}
