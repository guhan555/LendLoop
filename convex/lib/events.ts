import type { MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
export async function emit(
  ctx: MutationCtx,
  kind: Doc<"automationEvents">["kind"],
  recipientId: Id<"users">,
  r: Doc<"borrowRequests">,
  loanId?: Id<"loans">,
  suffix = "",
) {
  const eventKey = [kind, r._id, recipientId, loanId ?? "", suffix].join(":");
  if (
    await ctx.db
      .query("automationEvents")
      .withIndex("by_key", (q) => q.eq("eventKey", eventKey))
      .unique()
  )
    return;
  const t = await ctx.db.get(r.toolId);
  await ctx.db.insert("automationEvents", {
    eventKey,
    kind,
    recipientId,
    requestId: r._id,
    ...(loanId ? { loanId } : {}),
    toolName: t?.name ?? "Tool",
    startDate: r.startDate,
    endDate: r.endDate,
    status: "pending",
    attempts: 0,
    nextAttemptAt: Date.now(),
  });
}
export async function finishRetirement(ctx: MutationCtx, toolId: Id<"tools">) {
  const t = await ctx.db.get(toolId);
  if (t?.status !== "retiring") return;
  if (
    !(await ctx.db
      .query("loans")
      .withIndex("by_tool_status", (q) =>
        q.eq("toolId", toolId).eq("status", "open"),
      )
      .first())
  )
    await ctx.db.patch(toolId, { status: "inactive", updatedAt: Date.now() });
}
