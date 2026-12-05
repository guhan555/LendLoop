import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import { fail, overlaps, overdue } from "./domain";
import { MAX_OPEN_LOANS } from "./limits";

// The extra row detects legacy overflow. Callers must not decide availability
// from a truncated list: reject bookings or hide the listing on overflow.
export function openLoans(ctx: QueryCtx | MutationCtx, toolId: Id<"tools">) {
  return ctx.db
    .query("loans")
    .withIndex("by_tool_status", (q) =>
      q.eq("toolId", toolId).eq("status", "open"),
    )
    .take(MAX_OPEN_LOANS + 1);
}

// Both requesting and approving read the same reservation index transactionally.
export async function assertAvailable(
  ctx: MutationCtx,
  toolId: Id<"tools">,
  dates: { startDate: string; endDate: string },
) {
  const loans = await openLoans(ctx, toolId);
  if (loans.length >= MAX_OPEN_LOANS) {
    fail("This listing has reached its open-loan limit. The owner must close existing loans before accepting more bookings.");
  }
  if (loans.some((loan) => overdue(loan))) {
    fail("This tool is overdue. New bookings are paused until it is returned.");
  }
  if (loans.some((loan) => overlaps(loan, dates))) {
    fail("These dates are already reserved. Choose another date range.");
  }
}
