"use client";
import { useState, useEffect } from "react";
import { useMutation, useQuery, useConvexAuth } from "convex/react";
import { UserButton } from "@clerk/nextjs";
import Link from "next/link";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { clerkConfigured } from "@/providers/AppProviders";
import { errorText } from "./ui";
import { PublicBoard, Catalog, Listings } from "@/features/tools/ToolViews";
import { Requests } from "@/features/requests/RequestViews";
import { LoanDetail } from "@/features/loans/LoanDetail";
import { Activity } from "@/features/automation/Activity";
import { Admin } from "./Admin";
export default function Board() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  return (
    <>
      <nav className="topbar">
        <Link className="wordmark" href="/">
          LendLoop
          <span className="brand-mark" aria-hidden="true">
            ↗
          </span>
        </Link>
        <span>Good tools. Shared.</span>
        {clerkConfigured && isAuthenticated && <UserButton />}
      </nav>
      {isLoading ? (
        <main>
          <p role="status">Connecting to your neighborhood…</p>
        </main>
      ) : isAuthenticated ? (
        <AccountReady />
      ) : (
        <main>
          <PublicBoard />
        </main>
      )}
      <footer>Less buying. More doing. Together.</footer>
    </>
  );
}
function AccountReady() {
  const sync = useMutation(api.users.sync);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    sync({})
      .then(() => {
        if (live) setReady(true);
      })
      .catch((e) => {
        if (live) setError(errorText(e));
      });
    return () => {
      live = false;
    };
  }, [sync]);
  return error ? (
    <main>
      <p role="alert">{error}</p>
      <button onClick={() => location.reload()}>Reconnect</button>
    </main>
  ) : ready ? (
    <Dashboard />
  ) : (
    <main>
      <p role="status">Preparing your account…</p>
    </main>
  );
}
type View = "browse" | "listings" | "mine" | "incoming" | "activity" | "admin";
function Dashboard() {
  const me = useQuery(api.users.me);
  const hasUnread = useQuery(api.automation.hasUnread);
  const [view, setView] = useState<View>("browse");
  const [loanId, setLoanId] = useState<Id<"loans"> | null>(null);
  return (
    <main>
      <div className="dashboard-heading">
        <div>
          <h1>Your neighborhood, equipped.</h1>
          <p>Welcome, {me?.displayName}. What are you making today?</p>
        </div>
      </div>
      <nav className="tabs" aria-label="Board views">
        {(
          [
            ["browse", "Browse tools"],
            ["listings", "My listings"],
            ["mine", "My requests"],
            ["incoming", "Incoming requests"],
            ["activity", "Notifications"],
            ...(me?.role === "admin" ? [["admin", "Admin"]] : []),
          ] as [View, string][]
        ).map(([v, name]) => (
          <button
            className={`board-tab ${view === v && !loanId ? "selected" : "secondary"}`}
            key={v}
            aria-label={
              v === "activity" && hasUnread
                ? "Notifications, unread messages"
                : undefined
            }
            onClick={() => {
              setView(v);
              setLoanId(null);
            }}
          >
            {name}
            {v === "activity" && hasUnread && (
              <span className="notification-dot" aria-hidden="true" />
            )}
          </button>
        ))}
      </nav>
      {loanId ? (
        <LoanDetail id={loanId} close={() => setLoanId(null)} />
      ) : view === "browse" ? (
        <Catalog />
      ) : view === "listings" ? (
        <Listings />
      ) : view === "mine" || view === "incoming" ? (
        <Requests view={view} open={setLoanId} />
      ) : view === "activity" ? (
        <Activity />
      ) : (
        <Admin open={setLoanId} />
      )}
    </main>
  );
}
