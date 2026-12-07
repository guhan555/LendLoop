import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { current } from "./lib/auth";
import { fail, phase } from "./lib/domain";
import { emit, finishRetirement } from "./lib/events";
import { rateLimit } from "./lib/rateLimit";
export const change = mutation({
  args: {
    loanId: v.id("loans"),
    action: v.union(
      v.literal("confirm"),
      v.literal("withdraw"),
      v.literal("cancel"),
      v.literal("return"),
    ),
  },
  handler: async (ctx, { loanId, action }) => {
    const u = await current(ctx);
    await rateLimit(ctx, u.tokenIdentifier);
    const l = await ctx.db.get(loanId);
    if (!l || (l.ownerId !== u._id && l.borrowerId !== u._id))
      fail("Only the loan participants can act.");
    const owner = l.ownerId === u._id;
    const mine = owner ? l.ownerConfirmedAt : l.borrowerConfirmedAt;
    const theirs = owner ? l.borrowerConfirmedAt : l.ownerConfirmedAt;
    if (action === "return" && !owner)
      fail("Only the owner can mark a return.");
    if (l.status !== "open") {
      if (
        (action === "return" && l.status === "returned") ||
        (action === "cancel" && l.status === "cancelled")
      )
        return;
      fail("This loan is closed.");
    }
    const r = await ctx.db.get(l.requestId);
    if (!r) fail("Request not found.");
    if (action === "cancel") {
      if (mine !== undefined || theirs !== undefined)
        fail("Handoff has begun. Cancellation is blocked.");
      await ctx.db.patch(l._id, {
        status: "cancelled",
        cancelledAt: Date.now(),
        cancelledBy: u._id,
        reason: "Cancelled by participant",
      });
      await emit(
        ctx,
        "loan.cancelled",
        owner ? l.borrowerId : l.ownerId,
        r,
        l._id,
      );
    }
    if (action === "confirm") {
      if (mine !== undefined) return;
      await ctx.db.patch(
        l._id,
        owner
          ? { ownerConfirmedAt: Date.now() }
          : { borrowerConfirmedAt: Date.now() },
      );
      await emit(
        ctx,
        "loan.handoff",
        owner ? l.borrowerId : l.ownerId,
        r,
        l._id,
        String(Date.now()),
      );
    }
    if (action === "withdraw") {
      if (theirs !== undefined)
        fail("The other party confirmed. Withdrawal is blocked.");
      if (mine === undefined) return;
      await ctx.db.patch(
        l._id,
        owner
          ? { ownerConfirmedAt: undefined }
          : { borrowerConfirmedAt: undefined },
      );
      const t = await ctx.db.get(l.toolId);
      if (t?.status === "inactive") {
        await ctx.db.patch(l._id, {
          status: "cancelled",
          cancelledAt: Date.now(),
          cancelledBy: u._id,
          reason: "Listing inactive after handoff withdrawal",
        });
        await emit(
          ctx,
          "loan.cancelled",
          owner ? l.borrowerId : l.ownerId,
          r,
          l._id,
        );
      }
    }
    if (action === "return") {
      if (phase(l) !== "in-progress")
        fail("Both handoff confirmations are required before return.");
      await ctx.db.patch(l._id, { status: "returned", returnedAt: Date.now() });
      await emit(ctx, "loan.returned", l.borrowerId, r, l._id);
    }
    await finishRetirement(ctx, l.toolId);
  },
});
export const detail = query({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const u = await current(ctx);
    const l = await ctx.db.get(loanId);
    if (
      !l ||
      (l.ownerId !== u._id && l.borrowerId !== u._id && u.role !== "admin")
    )
      fail("You cannot view this loan.");
    const events = await ctx.db
      .query("automationEvents")
      .withIndex("by_loan", (q) => q.eq("loanId", l._id))
      .order("desc")
      .take(30);
    const reminders = await ctx.db
      .query("reminders")
      .withIndex("by_loan", (q) => q.eq("loanId", l._id))
      .order("desc")
      .take(30);
    const owner = await ctx.db.get(l.ownerId);
    return {
      ...l,
      phase: phase(l),
      toolName: (await ctx.db.get(l.toolId))?.name ?? "Tool",
      ownerName: owner?.displayName ?? "Neighbor",
      ownerTrustedLender: owner?.trustedLender ?? false,
      borrowerName: (await ctx.db.get(l.borrowerId))?.displayName ?? "Neighbor",
      events,
      reminders,
    };
  },
});
