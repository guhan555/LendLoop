import { internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { fail } from "./lib/domain";
import type { Id } from "./_generated/dataModel";

const demoUsers = v.object({
  admin: v.string(),
  lender: v.string(),
  borrower: v.string(),
});

export const run = internalMutation({
  args: { clerkIds: demoUsers },
  handler: async (ctx, { clerkIds }) => {
    if (process.env.ALLOW_DEMO_SEED !== "true") {
      fail("Set ALLOW_DEMO_SEED=true on your local Convex deployment first.");
    }
    const issuer = process.env.CLERK_FRONTEND_API_URL;
    if (!issuer || !issuer.endsWith(".clerk.accounts.dev")) {
      fail("Demo seeding requires a Clerk development instance.");
    }
    const ids = Object.values(clerkIds);
    if (new Set(ids).size !== 3 || ids.some(id => !/^user_[a-zA-Z0-9]+$/.test(id))) {
      fail("Provide three distinct Clerk user IDs.");
    }

    const profiles = [
      { key: "admin", name: "Robin Admin", role: "admin" },
      { key: "lender", name: "Alex Lender", role: "user" },
      { key: "borrower", name: "Sam Borrower", role: "user" },
    ] as const;
    const users = new Map<string, Id<"users">>();

    for (const profile of profiles) {
      const clerkId = clerkIds[profile.key];
      const fixtureKey = "demo:" + profile.key;
      const previous = await ctx.db.query("users")
        .withIndex("by_fixture", q => q.eq("fixtureKey", fixtureKey)).unique();
      if (previous && previous.clerkId !== clerkId) {
        fail("A seeded Clerk identity changed. Clear the local demo data before reseeding.");
      }
      const existing = await ctx.db.query("users")
        .withIndex("by_clerk", q => q.eq("clerkId", clerkId)).unique();
      const values = {
        clerkId,
        tokenIdentifier: issuer + "|" + clerkId,
        displayName: profile.name,
        role: profile.role,
        fixtureKey,
      };
      if (existing) {
        await ctx.db.patch(existing._id, values);
        users.set(profile.key, existing._id);
      } else {
        users.set(profile.key, await ctx.db.insert("users", values));
      }
    }

    const tools = [
      { key: "drill", name: "Cordless drill", category: "power-tools", description: "Cordless drill with a charger and a set of drill bits." },
      { key: "spade", name: "Garden spade", category: "garden", description: "A sturdy spade for planting and small garden projects." },
      { key: "mixer", name: "Stand mixer", category: "kitchen", description: "Stand mixer with a mixing bowl and dough hook." },
      { key: "tent", name: "Two-person tent", category: "camping", description: "Two-person tent with poles, pegs and a groundsheet." },
    ] as const;
    for (const tool of tools) {
      const fixtureKey = "demo:" + tool.key;
      const existing = await ctx.db.query("tools")
        .withIndex("by_fixture", q => q.eq("fixtureKey", fixtureKey)).unique();
      if (existing) continue; // Preserve edits and lending state on repeated runs.
      await ctx.db.insert("tools", {
        fixtureKey,
        ownerId: users.get("lender")!,
        name: tool.name,
        category: tool.category,
        condition: "good",
        description: tool.description,
        status: "active",
        hidden: false,
        updatedAt: Date.now(),
      });
    }
    return { users: profiles.length, tools: tools.length };
  },
});
