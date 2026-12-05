import { internalQuery, internalMutation } from "./_generated/server";
import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import { dayAt, reminderKind, fail } from "./lib/domain";
import { boundedPage } from "./lib/limits";
export const candidates = internalQuery({
  args: {
    paginationOpts: paginationOptsValidator,
    now: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const result = await ctx.db
      .query("loans")
      .withIndex("by_status_end", (q) => q.eq("status", "open"))
      .paginate(boundedPage(args.paginationOpts));
    const page = [];
    const now = args.now ?? Date.now();
    for (const l of result.page) {
      const kind = reminderKind(l, now);
      if (!kind) continue;
      const recipientId =
        kind === "overdue" || l.ownerConfirmedAt !== undefined
          ? l.borrowerId
          : l.ownerId;
      page.push({
        loanId: l._id,
        kind,
        recipientId,
        date: dayAt(now),
        toolName: (await ctx.db.get(l.toolId))?.name ?? "Tool",
        endDate: l.endDate,
      });
    }
    return { ...result, page };
  },
});
export const deliver = internalMutation({
  args: {
    loanId: v.id("loans"),
    kind: v.union(v.literal("handoff"), v.literal("overdue")),
    recipientId: v.id("users"),
    date: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("reminders")
      .withIndex("by_key", (q) =>
        q
          .eq("loanId", args.loanId)
          .eq("kind", args.kind)
          .eq("recipientId", args.recipientId)
          .eq("date", args.date),
      )
      .unique();
    if (existing) return { status: existing.status, duplicate: true };
    const l = await ctx.db.get(args.loanId);
    if (!l) fail("Unknown loan.");
    const kind = reminderKind(l);
    const recipient =
      kind === "overdue" || l.ownerConfirmedAt !== undefined
        ? l.borrowerId
        : l.ownerId;
    const eligible =
      kind === args.kind &&
      recipient === args.recipientId &&
      args.date === dayAt();
    await ctx.db.insert("reminders", {
      ...args,
      status: eligible ? "sent" : "skipped",
      ...(eligible ? { sentAt: Date.now() } : {}),
    });
    return { status: eligible ? "sent" : "skipped", duplicate: false };
  },
});
