import { ConvexError } from "convex/values";

export const label = (value: string) => value.replaceAll("-", " ");
const eventLabels: Record<string, string> = {
  "request.created": "Borrow request received",
  "request.approved": "Request approved",
  "request.declined": "Request declined",
  "request.cancelled": "Request cancelled",
  "loan.cancelled": "Loan cancelled",
  "loan.handoff": "Handoff confirmation",
  "loan.returned": "Tool returned",
};
export const eventLabel = (kind: string) => eventLabels[kind] ?? label(kind);
export function deliveryLabel(status: "pending" | "delivered" | "failed") {
  return {
    pending: "Notification queued",
    delivered: "Notification delivered",
    failed: "Notification delivery failed",
  }[status];
}
export function errorText(error: unknown) {
  if (error instanceof ConvexError && typeof error.data === "string") {
    return error.data;
  }
  return error instanceof Error
    ? error.message.split("Uncaught ConvexError: ").pop()!.split("\n")[0]
    : "The operation failed. Please try again.";
}
export function More({
  status,
  loadMore,
}: {
  status: string;
  loadMore: (n: number) => void;
}) {
  return status === "CanLoadMore" ? (
    <button className="secondary" onClick={() => loadMore(20)}>
      Load more
    </button>
  ) : status === "LoadingMore" ? (
    <p role="status">Loading…</p>
  ) : null;
}
