"use client";
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { label, deliveryLabel, errorText, eventLabel } from "@/components/ui";
export function LoanDetail({
  id,
  close,
}: {
  id: Id<"loans">;
  close: () => void;
}) {
  const loan = useQuery(api.loans.detail, { loanId: id }),
    me = useQuery(api.users.me);
  const change = useMutation(api.loans.change);
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function act(action: "confirm" | "withdraw" | "cancel" | "return") {
    setBusy(true);
    setError("");
    try {
      await change({ loanId: id, action });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  if (!loan) return <p role="status">Loading loan…</p>;
  const owner = loan.ownerId === me?._id,
    participant = owner || loan.borrowerId === me?._id;
  const mine = owner ? loan.ownerConfirmedAt : loan.borrowerConfirmedAt,
    theirs = owner ? loan.borrowerConfirmedAt : loan.ownerConfirmedAt;
  return (
    <section className="panel">
      <button className="secondary" onClick={close}>
        Back to board
      </button>
      <h2>{loan.toolName}</h2>
      <span className="badge">{label(loan.phase)}</span>
      <p>
        {loan.startDate} through {loan.endDate}
      </p>
      <p>
        Lender: {loan.ownerName}{" "}
        {loan.ownerTrustedLender && <span className="badge">Trusted Lender</span>}
      </p>
      <p>Borrower: {loan.borrowerName}</p>
      <ul className="confirmations">
        <li>
          Owner handed over:{" "}
          {loan.ownerConfirmedAt !== undefined ? "Confirmed" : "Waiting"}
        </li>
        <li>
          Borrower received:{" "}
          {loan.borrowerConfirmedAt !== undefined ? "Confirmed" : "Waiting"}
        </li>
      </ul>
      {error && <p role="alert">{error}</p>}
      {loan.status === "open" && participant && (
        <div className="actions">
          {mine === undefined && (
            <button disabled={busy} onClick={() => act("confirm")}>
              {owner ? "Confirm item handed over" : "Confirm item received"}
            </button>
          )}
          {mine !== undefined && theirs === undefined && (
            <button
              className="secondary"
              disabled={busy}
              onClick={() => act("withdraw")}
            >
              Withdraw my confirmation
            </button>
          )}
          {mine === undefined && theirs === undefined && (
            <button
              className="danger"
              disabled={busy}
              onClick={() => act("cancel")}
            >
              Cancel loan
            </button>
          )}
          {owner && loan.phase === "in-progress" && (
            <button disabled={busy} onClick={() => act("return")}>
              Mark returned
            </button>
          )}
        </div>
      )}
      <h3>Recent automation activity</h3>
      {loan.events.map((e) => (
        <p key={e._id}>
          {eventLabel(e.kind)} · {deliveryLabel(e.status)}
          {e.deliveredAt
            ? " · " + new Date(e.deliveredAt).toLocaleString()
            : ""}
        </p>
      ))}
      {loan.reminders.map((r) => (
        <p key={r._id}>
          {r.kind} reminder · {r.status} · {r.date}
        </p>
      ))}
      {!loan.events.length && !loan.reminders.length && (
        <p>No automation activity yet.</p>
      )}
    </section>
  );
}
