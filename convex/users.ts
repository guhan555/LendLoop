import { mutation, query } from "./_generated/server";
import { current } from "./lib/auth";
import { fail } from "./lib/domain";
import { rateLimit } from "./lib/rateLimit";
export const me = query({
  args: {},
  handler: async (ctx) => {
    const u = await current(ctx);
    return {
      _id: u._id,
      displayName: u.displayName,
      role: u.role,
      clerkId: u.clerkId,
    };
  },
});
export const sync = mutation({
  args: {},
  handler: async (ctx) => {
    const i = await ctx.auth.getUserIdentity();
    if (!i) fail("Please sign in.");
    await rateLimit(ctx, i.tokenIdentifier, "accountSync");
    const u = await ctx.db
      .query("users")
      .withIndex("by_token", (q) => q.eq("tokenIdentifier", i.tokenIdentifier))
      .unique();
    const displayName = (i.name?.trim() || i.nickname?.trim())?.slice(0, 80);
    if (u) {
      // A Clerk account without name fields must not erase its seeded name.
      if (displayName) await ctx.db.patch(u._id, { displayName });
      return u._id;
    }
    return ctx.db.insert("users", {
      tokenIdentifier: i.tokenIdentifier,
      clerkId: i.subject,
      displayName: displayName ?? "Neighbor",
      role: "user",
    });
  },
});
