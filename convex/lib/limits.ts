import type { PaginationOptions } from "convex/server";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import { fail } from "./domain";

export const MAX_PENDING_REQUESTS = 50;
export const MAX_OPEN_LOANS = 50;
const MAX_PAGE_SIZE = 25;

export function boundedPage(options: PaginationOptions): PaginationOptions {
  if (!Number.isSafeInteger(options.numItems) || options.numItems < 1) {
    fail("Invalid page size.");
  }
  if ((options.cursor?.length ?? 0) > 8192 || (options.endCursor?.length ?? 0) > 8192) {
    fail("Invalid pagination cursor.");
  }
  return {
    ...options,
    numItems: Math.min(options.numItems, MAX_PAGE_SIZE),
    // Also bound client-supplied endCursor ranges during reactive pagination.
    maximumRowsRead: MAX_PAGE_SIZE,
    maximumBytesRead: 128 * 1024,
  };
}

export async function pendingRequests(ctx: QueryCtx | MutationCtx, toolId: Id<"tools">) {
  const requests = await ctx.db
    .query("borrowRequests")
    .withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", "pending"))
    .take(MAX_PENDING_REQUESTS + 1);
  if (requests.length > MAX_PENDING_REQUESTS) {
    fail("This listing has too many pending requests. Decline or cancel individual requests before continuing.");
  }
  return requests;
}
