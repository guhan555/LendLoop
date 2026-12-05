import { ConvexError } from "convex/values";
export function fail(message: string): never {
  throw new ConvexError(message);
}
export function dayAt(
  now = Date.now(),
  zone = process.env.BOARD_TIMEZONE ?? "Asia/Kolkata",
) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}
export function validateDates(start: string, end: string, today = dayAt()) {
  for (const value of [start, end])
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      !Number.isFinite(Date.parse(value)) ||
      new Date(value).toISOString().slice(0, 10) !== value
    )
      fail("Use valid calendar dates.");
  if (start < today) fail("Start date cannot be in the past.");
  if (end < start) fail("End date must be on or after start.");
}
export function overlaps(
  a: { startDate: string; endDate: string },
  b: { startDate: string; endDate: string },
) {
  return a.startDate <= b.endDate && b.startDate <= a.endDate;
}
type Loan = {
  status: string;
  ownerConfirmedAt?: number;
  borrowerConfirmedAt?: number;
  endDate: string;
};
export function phase(l: Loan) {
  return l.status !== "open"
    ? l.status
    : l.ownerConfirmedAt !== undefined && l.borrowerConfirmedAt !== undefined
      ? "in-progress"
      : l.ownerConfirmedAt !== undefined || l.borrowerConfirmedAt !== undefined
        ? "handoff-pending"
        : "reserved";
}
export function overdue(l: Loan, today = dayAt()) {
  return phase(l) === "in-progress" && l.endDate < today;
}
export function text(value: string, label: string, max: number) {
  const clean = value.trim();
  if (!clean || clean.length > max)
    fail(label + " must contain 1–" + max + " characters.");
  return clean;
}
export function reminderKind(
  l: Loan,
  now = Date.now(),
): "handoff" | "overdue" | null {
  if (overdue(l, dayAt(now))) return "overdue";
  const first = l.ownerConfirmedAt ?? l.borrowerConfirmedAt;
  return phase(l) === "handoff-pending" &&
    first !== undefined &&
    now - first >= 86400000
    ? "handoff"
    : null;
}
