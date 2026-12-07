import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { category, condition } from "./lib/validators";
import { current, admin } from "./lib/auth";
import { dayAt, fail, overdue, text } from "./lib/domain";
import { emit } from "./lib/events";
import { openLoans } from "./lib/availability";
import { boundedPage, MAX_OPEN_LOANS, pendingRequests } from "./lib/limits";
import { rateLimit } from "./lib/rateLimit";
const fields = {
  name: v.string(),
  category,
  condition,
  description: v.string(),
};
export const publicCatalog = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    const result = await ctx.db
      .query("tools")
      .withIndex("by_status_category", (q) => q.eq("status", "active"))
      .paginate(boundedPage(args.paginationOpts));
    const page = [];
    const today = dayAt(
      (await ctx.db.query("clock").first())?.now ?? Date.now(),
    );
    for (const t of result.page) {
      if (t.hidden) continue;
      const loans = await openLoans(ctx, t._id);
      if (loans.length >= MAX_OPEN_LOANS) continue;
      if (
        !loans.some(
          (l) =>
            (l.startDate <= today && l.endDate >= today) ||
            l.ownerConfirmedAt !== undefined ||
            l.borrowerConfirmedAt !== undefined,
        )
      )
        page.push({ name: t.name, category: t.category });
    }
    return { ...result, page };
  },
});
export const catalog = query({
  args: {
    category: v.optional(category),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    await current(ctx);
    const result = await ctx.db
      .query("tools")
      .withIndex("by_status_category", (q) =>
        args.category
          ? q.eq("status", "active").eq("category", args.category)
          : q.eq("status", "active"),
      )
      .paginate(boundedPage(args.paginationOpts));
    const today = dayAt(
      (await ctx.db.query("clock").first())?.now ?? Date.now(),
    );
    const page = [];
    for (const t of result.page) {
      if (t.hidden) continue;
      const owner = await ctx.db.get(t.ownerId);
      const open = await openLoans(ctx, t._id);
      page.push({
        ...t,
        ownerName: owner?.displayName ?? "Neighbor",
        ownerTrustedLender: owner?.trustedLender ?? false,
        availability:
          open.length >= MAX_OPEN_LOANS
            ? "capacity-reached"
            : open.some((l) => overdue(l, today))
              ? "overdue"
              : open.some(
                (l) =>
                  (l.startDate <= today && today <= l.endDate) ||
                  l.ownerConfirmedAt !== undefined ||
                  l.borrowerConfirmedAt !== undefined,
                )
                ? "on-loan"
                : "available",
      });
    }
    return { ...result, page };
  },
});
export const mine = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    const u = await current(ctx);
    return ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", u._id))
      .order("desc")
      .paginate(boundedPage(args.paginationOpts));
  },
});
export const availability = query({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    await current(ctx);
    const tool = await ctx.db.get(toolId);
    const today = dayAt(
      (await ctx.db.query("clock").first())?.now ?? Date.now(),
    );
    const acceptingRequests = !!tool && !tool.hidden && tool.status === "active";
    const loans = acceptingRequests ? await openLoans(ctx, toolId) : [];
    // Only calendar dates leave the backend, never other borrowers' identities.
    return {
      today,
      acceptingRequests: acceptingRequests && loans.length < MAX_OPEN_LOANS,
      overdue: loans.some((loan) => overdue(loan, today)),
      reservations: (loans.length > MAX_OPEN_LOANS ? [] : loans)
        .filter((loan) => loan.endDate >= today)
        .map(({ startDate, endDate }) => ({ startDate, endDate }))
        .sort((a, b) => a.startDate.localeCompare(b.startDate)),
    };
  },
});
export const save = mutation({
  args: { toolId: v.optional(v.id("tools")), ...fields },
  handler: async (ctx, args) => {
    const u = await current(ctx);
    await rateLimit(ctx, u.tokenIdentifier);
    if (!args.toolId) {
      await rateLimit(ctx, u.tokenIdentifier, "listingMinute");
      await rateLimit(ctx, u.tokenIdentifier, "listingHour");
    }
    const values = {
      name: text(args.name, "Name", 100),
      category: args.category,
      condition: args.condition,
      description: text(args.description, "Description", 500),
      updatedAt: Date.now(),
    };
    if (args.toolId) {
      const t = await ctx.db.get(args.toolId);
      if (!t || t.ownerId !== u._id)
        fail("Only the owner can edit this listing.");
      await ctx.db.patch(t._id, values);
      return t._id;
    }
    return ctx.db.insert("tools", {
      ...values,
      ownerId: u._id,
      status: "active",
      hidden: false,
    });
  },
});
export const reactivate = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    const u = await current(ctx);
    await rateLimit(ctx, u.tokenIdentifier);
    const t = await ctx.db.get(toolId);
    if (!t || t.ownerId !== u._id) fail("Only the owner can reactivate.");
    if (t.hidden) fail("An administrator has hidden this listing.");
    await ctx.db.patch(toolId, { status: "active", updatedAt: Date.now() });
  },
});
export const deactivate = mutation({
  args: {
    toolId: v.id("tools"),
    mode: v.union(v.literal("now"), v.literal("finish")),
  },
  handler: async (ctx, { toolId, mode }) => {
    const u = await current(ctx);
    await rateLimit(ctx, u.tokenIdentifier);
    const t = await ctx.db.get(toolId);
    if (!t || t.ownerId !== u._id) fail("Only the owner can deactivate.");
    const pending = await pendingRequests(ctx, toolId);
    const open = await openLoans(ctx, toolId);
    if (open.length > MAX_OPEN_LOANS) {
      fail("This listing has too many open loans. Close individual loans before deactivating it.");
    }
    for (const r of pending) {
      await ctx.db.patch(r._id, {
        status: "declined",
        reason: "Listing deactivated",
        decidedBy: u._id,
        updatedAt: Date.now(),
      });
      await emit(ctx, "request.declined", r.borrowerId, r);
    }
    let remaining = 0;
    for (const l of open) {
      if (
        mode === "now" &&
        l.ownerConfirmedAt === undefined &&
        l.borrowerConfirmedAt === undefined
      ) {
        await ctx.db.patch(l._id, {
          status: "cancelled",
          cancelledAt: Date.now(),
          cancelledBy: u._id,
          reason: "Owner stopped lending",
        });
        const r = await ctx.db.get(l.requestId);
        if (r) await emit(ctx, "loan.cancelled", l.borrowerId, r, l._id);
      } else remaining++;
    }
    await ctx.db.patch(toolId, {
      status: mode === "finish" && remaining ? "retiring" : "inactive",
      updatedAt: Date.now(),
    });
  },
});
export const moderate = mutation({
  args: { toolId: v.id("tools"), hidden: v.boolean(), reason: v.string() },
  handler: async (ctx, args) => {
    const u = await admin(ctx);
    await rateLimit(ctx, u.tokenIdentifier);
    if (!(await ctx.db.get(args.toolId))) fail("Listing not found.");
    await ctx.db.patch(args.toolId, {
      hidden: args.hidden,
      hiddenReason: args.hidden ? text(args.reason, "Reason", 250) : undefined,
      updatedAt: Date.now(),
    });
  },
});
export const all = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    await admin(ctx);
    const result = await ctx.db
      .query("tools")
      .order("desc")
      .paginate(boundedPage(args.paginationOpts));
    return {
      ...result,
      page: await Promise.all(
        result.page.map(async (tool) => {
          const owner = await ctx.db.get(tool.ownerId);
          return {
            ...tool,
            ownerName: owner?.displayName ?? "Neighbor",
          };
        }),
      ),
    };
  },
});
