import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { current } from "./lib/auth";
import { fail, overlaps, validateDates } from "./lib/domain";
import { assertAvailable } from "./lib/availability";
import { emit } from "./lib/events";
import { boundedPage, MAX_PENDING_REQUESTS, pendingRequests } from "./lib/limits";
import { rateLimit } from "./lib/rateLimit";
export const create = mutation({
  args: { toolId: v.id("tools"), startDate: v.string(), endDate: v.string() },
  handler: async (ctx, args) => {
    const u = await current(ctx);
    await rateLimit(ctx, u.tokenIdentifier);
    await rateLimit(ctx, u.tokenIdentifier, "requestMinute");
    await rateLimit(ctx, u.tokenIdentifier, "requestHour");
    validateDates(args.startDate, args.endDate);
    const tool = await ctx.db.get(args.toolId);
    if (!tool || tool.hidden || tool.status !== "active")
      fail("This listing is not accepting requests.");
    if (tool.ownerId === u._id) fail("You cannot borrow your own tool.");
    await assertAvailable(ctx, tool._id, args);
    const pending = await pendingRequests(ctx, tool._id);
    if (
      pending.some(
        (r) =>
          r.borrowerId === u._id &&
          r.startDate === args.startDate &&
          r.endDate === args.endDate,
      )
    )
      fail("You already requested these dates.");
    if (pending.length >= MAX_PENDING_REQUESTS) {
      fail("This listing has reached its pending-request limit. Try again after the owner reviews existing requests.");
    }
    const id = await ctx.db.insert("borrowRequests", {
      ...args,
      ownerId: tool.ownerId,
      borrowerId: u._id,
      status: "pending",
      updatedAt: Date.now(),
    });
    await emit(ctx, "request.created", tool.ownerId, (await ctx.db.get(id))!);
    return id;
  },
});
export const decide = mutation({
  args: {
    requestId: v.id("borrowRequests"),
    decision: v.union(
      v.literal("approve"),
      v.literal("decline"),
      v.literal("cancel"),
    ),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, { requestId, decision, reason }) => {
    const u = await current(ctx);
    await rateLimit(ctx, u.tokenIdentifier);
    const r = await ctx.db.get(requestId);
    if (!r) fail("Request not found.");
    if (
      !(decision === "cancel"
        ? r.borrowerId === u._id || u.role === "admin"
        : r.ownerId === u._id)
    )
      fail("You cannot perform this action.");
    if (decision === "approve" && r.status === "approved")
      return (
        (
          await ctx.db
            .query("loans")
            .withIndex("by_request", (q) => q.eq("requestId", r._id))
            .unique()
        )?._id ?? null
      );
    if (r.status !== "pending") {
      if (
        decision !== "approve" &&
        r.status === (decision === "cancel" ? "cancelled" : "declined")
      )
        return null;
      fail("This request has already been decided.");
    }
    if (
      decision === "cancel" &&
      u.role === "admin" &&
      r.borrowerId !== u._id &&
      !reason?.trim()
    )
      fail("A moderation reason is required.");
    if (decision !== "approve") {
      await ctx.db.patch(r._id, {
        status: decision === "cancel" ? "cancelled" : "declined",
        reason: reason?.trim().slice(0, 250),
        decidedBy: u._id,
        updatedAt: Date.now(),
      });
      await emit(
        ctx,
        decision === "cancel" ? "request.cancelled" : "request.declined",
        decision === "cancel" ? r.ownerId : r.borrowerId,
        r,
      );
      if (decision === "cancel" && u._id !== r.borrowerId) {
        await emit(ctx, "request.cancelled", r.borrowerId, r);
      }
      return null;
    }
    validateDates(r.startDate, r.endDate);
    const t = await ctx.db.get(r.toolId);
    if (!t || t.hidden || t.status !== "active") fail("Listing unavailable.");
    await assertAvailable(ctx, r.toolId, r);
    const loanId = await ctx.db.insert("loans", {
      requestId: r._id,
      toolId: r.toolId,
      ownerId: r.ownerId,
      borrowerId: r.borrowerId,
      startDate: r.startDate,
      endDate: r.endDate,
      status: "open",
    });
    await ctx.db.patch(r._id, {
      status: "approved",
      decidedBy: u._id,
      updatedAt: Date.now(),
    });
    await emit(ctx, "request.approved", r.borrowerId, r, loanId);
    const pending = await pendingRequests(ctx, r.toolId);
    for (const other of pending)
      if (overlaps(other, r)) {
        await ctx.db.patch(other._id, {
          status: "declined",
          reason: "Another request was approved for overlapping dates",
          decidedBy: u._id,
          updatedAt: Date.now(),
        });
        await emit(ctx, "request.declined", other.borrowerId, other);
      }
    return loanId;
  },
});
export const list = query({
  args: {
    view: v.union(v.literal("mine"), v.literal("incoming"), v.literal("all")),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    const u = await current(ctx);
    if (args.view === "all" && u.role !== "admin")
      fail("Administrator access required.");
    const q = ctx.db.query("borrowRequests");
    const result = await (
      args.view === "all"
        ? q
        : args.view === "mine"
          ? q.withIndex("by_borrower", (q) => q.eq("borrowerId", u._id))
          : q.withIndex("by_owner", (q) => q.eq("ownerId", u._id))
    )
      .order("desc")
      .paginate(boundedPage(args.paginationOpts));
    return {
      ...result,
      page: await Promise.all(
        result.page.map(async (r) => ({
          ...r,
          toolName: (await ctx.db.get(r.toolId))?.name ?? "Tool",
          borrowerName:
            (await ctx.db.get(r.borrowerId))?.displayName ?? "Neighbor",
          ownerName: (await ctx.db.get(r.ownerId))?.displayName ?? "Neighbor",
          loanId: (
            await ctx.db
              .query("loans")
              .withIndex("by_request", (q) => q.eq("requestId", r._id))
              .unique()
          )?._id,
        })),
      ),
    };
  },
});
