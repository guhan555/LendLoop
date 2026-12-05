import { internalMutation } from "./_generated/server";
export const tick = internalMutation({
  args: {},
  handler: async (ctx) => {
    const row = await ctx.db.query("clock").first();
    if (row) await ctx.db.patch(row._id, { now: Date.now() });
    else await ctx.db.insert("clock", { now: Date.now() });
  },
});
