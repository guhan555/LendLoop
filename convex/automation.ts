import {
  internalMutation,
  internalQuery,
  internalAction,
  query,
  mutation,
} from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { admin, current } from "./lib/auth";
import { fail } from "./lib/domain";
import { hmac } from "./lib/signing";
import { boundedPage } from "./lib/limits";
import { rateLimit, takeRateLimit } from "./lib/rateLimit";
export const allowCallback = internalMutation({
  args: {},
  handler: (ctx) => takeRateLimit(ctx, "n8n", "automation"),
});
export const due = internalQuery({
  args: { now: v.number() },
  handler: (ctx, { now }) =>
    ctx.db
      .query("automationEvents")
      .withIndex("by_status_next", (q) =>
        q.eq("status", "pending").lte("nextAttemptAt", now),
      )
      .take(25),
});
export const claim = internalMutation({
  args: { id: v.id("automationEvents") },
  handler: async (ctx, { id }) => {
    const e = await ctx.db.get(id);
    if (!e || e.status !== "pending" || (e.leaseUntil ?? 0) > Date.now())
      return null;
    const leaseUntil = Date.now() + 60000;
    await ctx.db.patch(id, {
      leaseUntil,
      attempts: e.attempts + 1,
      nextAttemptAt: leaseUntil,
    });
    return { ...e, attempts: e.attempts + 1 };
  },
});
export const result = internalMutation({
  args: { id: v.id("automationEvents"), error: v.optional(v.string()) },
  handler: async (ctx, { id, error }) => {
    const e = await ctx.db.get(id);
    if (!e || e.status === "delivered") return;
    await ctx.db.patch(id, {
      status: e.attempts >= 5 ? "failed" : "pending",
      leaseUntil: undefined,
      nextAttemptAt: Date.now() + Math.min(3600000, 30000 * 2 ** e.attempts),
      lastError: (error ?? "No durable delivery acknowledgement").slice(0, 300),
    });
  },
});
export const deliver = internalMutation({
  args: { eventId: v.id("automationEvents") },
  handler: async (ctx, { eventId }) => {
    const e = await ctx.db.get(eventId);
    if (!e) fail("Unknown event.");
    if (e.status === "delivered") return { duplicate: true };
    await ctx.db.patch(eventId, {
      status: "delivered",
      deliveredAt: Date.now(),
      leaseUntil: undefined,
      lastError: undefined,
    });
    return { duplicate: false };
  },
});
export const dispatch = internalAction({
  args: {},
  handler: async (ctx) => {
    const list = await ctx.runQuery(internal.automation.due, {
      now: Date.now(),
    });
    for (const item of list) {
      const e = await ctx.runMutation(internal.automation.claim, {
        id: item._id,
      });
      if (!e) continue;
      try {
        const secret = process.env.CONVEX_TO_N8N_SECRET;
        const url = process.env.N8N_WEBHOOK_URL;
        if (!secret || !url)
          throw Error("Automation integration is not configured.");
        const payload = JSON.stringify({
          version: 1,
          eventId: e._id,
          kind: e.kind,
          recipientId: e.recipientId,
          toolName: e.toolName,
          startDate: e.startDate,
          endDate: e.endDate,
        });
        const timestamp = String(Date.now());
        const signature = await hmac(secret, timestamp + "\n" + payload);
        const response = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ payload, timestamp, signature }),
          signal: AbortSignal.timeout(20000),
        });
        if (!response.ok) throw Error("n8n returned HTTP " + response.status);
        await ctx.runMutation(internal.automation.result, { id: e._id });
      } catch (error) {
        await ctx.runMutation(internal.automation.result, {
          id: e._id,
          error: error instanceof Error ? error.message : "Dispatch failed",
        });
      }
    }
  },
});
export const retry = mutation({
  args: { id: v.id("automationEvents") },
  handler: async (ctx, { id }) => {
    const user = await admin(ctx);
    await rateLimit(ctx, user.tokenIdentifier);
    const e = await ctx.db.get(id);
    if (!e) fail("Event not found.");
    if (e.status === "delivered") return;
    await ctx.db.patch(id, {
      status: "pending",
      attempts: 0,
      nextAttemptAt: Date.now(),
      leaseUntil: undefined,
      lastError: undefined,
    });
  },
});
async function latestNotificationAt(
  ctx: QueryCtx | MutationCtx,
  recipientId: Id<"users">,
) {
  const [event, reminder] = await Promise.all([
    ctx.db
      .query("automationEvents")
      .withIndex("by_recipient", (q) => q.eq("recipientId", recipientId))
      .order("desc")
      .first(),
    ctx.db
      .query("reminders")
      .withIndex("by_recipient", (q) => q.eq("recipientId", recipientId))
      .order("desc")
      .first(),
  ]);
  return Math.max(event?._creationTime ?? 0, reminder?._creationTime ?? 0);
}
export const hasUnread = query({
  args: {},
  handler: async (ctx) => {
    const user = await current(ctx);
    const latest = await latestNotificationAt(ctx, user._id);
    return latest > (user.lastNotificationReadAt ?? 0);
  },
});
export const markRead = mutation({
  args: { through: v.number() },
  handler: async (ctx, { through }) => {
    const user = await current(ctx);
    await rateLimit(ctx, user.tokenIdentifier, "notificationRead");
    if (!Number.isFinite(through) || through < 0) {
      fail("Invalid notification timestamp.");
    }
    // Bound client input to existing notifications and never move backwards.
    const readAt = Math.min(through, await latestNotificationAt(ctx, user._id));
    if (readAt > (user.lastNotificationReadAt ?? 0)) {
      await ctx.db.patch(user._id, { lastNotificationReadAt: readAt });
    }
  },
});
export const activity = query({
  args: {},
  handler: async (ctx) => {
    const u = await current(ctx);
    const events = await ctx.db
      .query("automationEvents")
      .withIndex("by_recipient", (q) => q.eq("recipientId", u._id))
      .order("desc")
      .take(30);
    const reminders = await ctx.db
      .query("reminders")
      .withIndex("by_recipient", (q) => q.eq("recipientId", u._id))
      .order("desc")
      .take(30);
    // Use the loaded snapshot, so a later arrival is not marked read by mistake.
    const latestNotificationAt = Math.max(
      events[0]?._creationTime ?? 0,
      reminders[0]?._creationTime ?? 0,
    );
    return {
      events: await Promise.all(
        events.map(async (event) => ({
          ...event,
          requestStatus: event.kind.startsWith("request.")
            ? (await ctx.db.get(event.requestId))?.status
            : undefined,
        })),
      ),
      reminders,
      latestNotificationAt,
    };
  },
});
export const failures = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    await admin(ctx);
    return ctx.db
      .query("automationEvents")
      .withIndex("by_status_next", (q) => q.eq("status", "failed"))
      .paginate(boundedPage(args.paginationOpts));
  },
});
export const workflowFailures = query({
  args: {},
  handler: async (ctx) => {
    await admin(ctx);
    return ctx.db.query("automationFailures").order("desc").take(30);
  },
});
export const recordFailure = internalMutation({
  args: { executionId: v.string(), workflow: v.string(), message: v.string() },
  handler: async (ctx, args) => {
    if (
      await ctx.db
        .query("automationFailures")
        .withIndex("by_execution", (q) => q.eq("executionId", args.executionId))
        .unique()
    )
      return;
    await ctx.db.insert("automationFailures", {
      executionId: args.executionId.slice(0, 150),
      workflow: args.workflow.slice(0, 150),
      message: args.message.slice(0, 300),
      recordedAt: Date.now(),
    });
  },
});
