"use client";
import { useState } from "react";
import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { errorText, More } from "@/components/ui";
import { BorrowCalendar, rangeIsReserved, type BorrowDates } from "./BorrowCalendar";
export function BorrowForm({
  id,
  done,
}: {
  id: Id<"tools">;
  done: () => void;
}) {
  const create = useMutation(api.requests.create);
  const availability = useQuery(api.tools.availability, { toolId: id });
  const [dates, setDates] = useState<BorrowDates>({ startDate: "", endDate: "" });
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const unavailable = availability && (
    !availability.acceptingRequests
      ? "This listing is no longer accepting requests."
      : availability.overdue
        ? "This tool is overdue. New bookings are paused until it is returned."
        : ""
  );
  const selectionError = availability && dates.startDate && (
    dates.startDate < availability.today
      ? "Your start date is now in the past. Choose new dates."
      : dates.endDate && rangeIsReserved(dates, availability.reservations)
        ? "These dates are already reserved. Choose another date range."
        : ""
  );
  const canRequest = !!availability && !unavailable && !selectionError &&
    !!dates.startDate && !!dates.endDate && dates.endDate >= dates.startDate && !busy;
  return (
    <form
      className="borrow-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!canRequest) return;
        setBusy(true);
        setError("");
        try {
          await create({
            toolId: id,
            ...dates,
          });
          done();
        } catch (e) {
          setError(errorText(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      {availability ? (
        <BorrowCalendar
          today={availability.today}
          reservations={availability.reservations}
          value={dates}
          disabled={busy || !!unavailable}
          onChange={(nextDates) => {
            setDates(nextDates);
            setError("");
          }}
        />
      ) : (
        <p role="status">Loading available dates…</p>
      )}
      <button disabled={!canRequest}>{busy ? "Requesting…" : "Send request"}</button>
      {unavailable && <p className="notice" role="status">{unavailable}</p>}
      {selectionError && !unavailable && <p role="alert">{selectionError}</p>}
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
export function Requests({
  view,
  open,
}: {
  view: "mine" | "incoming" | "all";
  open: (id: Id<"loans">) => void;
}) {
  const { results, status, loadMore } = usePaginatedQuery(
    api.requests.list,
    { view },
    { initialNumItems: 20 },
  );
  const decide = useMutation(api.requests.decide);
  const [error, setError] = useState(""),
    [busy, setBusy] = useState<string | null>(null);
  async function act(
    requestId: Id<"borrowRequests">,
    decision: "approve" | "decline" | "cancel",
  ) {
    const reason =
      view === "all" ? prompt("Reason for cancellation") : undefined;
    if (view === "all" && !reason) return;
    setBusy(requestId);
    setError("");
    try {
      const id = await decide({
        requestId,
        decision,
        reason: reason ?? undefined,
      });
      if (id) open(id);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }
  return (
    <section>
      <h2>
        {view === "mine"
          ? "My requests"
          : view === "incoming"
            ? "Incoming requests"
            : "All requests"}
      </h2>
      {error && <p role="alert">{error}</p>}
      {results.map((r) => (
        <article className="listing" key={r._id}>
          <div>
            <h3>{r.toolName}</h3>
            <p>
              {r.startDate} through {r.endDate}
            </p>
            <small>
              {view === "mine"
                ? "Owner: " + r.ownerName
                : "Borrower: " + r.borrowerName}
            </small>
            {r.reason && <p>{r.reason}</p>}
          </div>
          <div className="listing-action">
            <span className="badge">{r.status}</span>
            {r.loanId && (
              <button className="secondary" onClick={() => open(r.loanId!)}>
                View loan
              </button>
            )}
            {r.status === "pending" &&
              (view === "incoming" ? (
                <div className="actions">
                  <button
                    disabled={busy === r._id}
                    onClick={() => act(r._id, "approve")}
                  >
                    Approve
                  </button>
                  <button
                    className="secondary"
                    disabled={busy === r._id}
                    onClick={() => act(r._id, "decline")}
                  >
                    Decline
                  </button>
                </div>
              ) : (
                <button
                  className="secondary"
                  disabled={busy === r._id}
                  onClick={() => act(r._id, "cancel")}
                >
                  Cancel request
                </button>
              ))}
          </div>
        </article>
      ))}
      {!results.length && status !== "LoadingFirstPage" && (
        <p>No requests yet.</p>
      )}
      <More status={status} loadMore={loadMore} />
    </section>
  );
}
