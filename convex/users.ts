import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { current, admin } from "./lib/auth";
import { fail } from "./lib/domain";
import { boundedPage } from "./lib/limits";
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
export const list = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    await admin(ctx);
    const result = await ctx.db
      .query("users")
      .order("desc")
      .paginate(boundedPage(args.paginationOpts));
    return {
      ...result,
      page: result.page.map((user) => ({
        _id: user._id,
        displayName: user.displayName,
        role: user.role,
        trustedLender: user.trustedLender ?? false,
      })),
    };
  },
});
export const setTrustedLender = mutation({
  args: { userId: v.id("users"), trustedLender: v.boolean() },
  handler: async (ctx, { userId, trustedLender }) => {
    const actor = await admin(ctx);
    await rateLimit(ctx, actor.tokenIdentifier);
    const user = await ctx.db.get(userId);
    if (!user) fail("Lender not found.");
    if ((user.trustedLender ?? false) === trustedLender) return;
    await ctx.db.patch(userId, {
      trustedLender,
      trustedLenderChangedAt: Date.now(),
      trustedLenderChangedBy: actor._id,
    });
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
