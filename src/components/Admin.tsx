"use client";
import { useState } from "react";
import { useMutation, useQuery, usePaginatedQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { errorText, More } from "./ui";
import { Requests } from "@/features/requests/RequestViews";
function UserTrustManagement() {
  const { results, status, loadMore } = usePaginatedQuery(
    api.users.list,
    {},
    { initialNumItems: 20 },
  );
  const setTrustedLender = useMutation(api.users.setTrustedLender);
  const [error, setError] = useState("");
  const [updatingUser, setUpdatingUser] = useState<Id<"users"> | null>(null);

  async function updateTrust(userId: Id<"users">, trustedLender: boolean) {
    setUpdatingUser(userId);
    setError("");
    try {
      await setTrustedLender({ userId, trustedLender });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setUpdatingUser(null);
    }
  }

  return (
    <section>
      <h2>Users</h2>
      <p>
        Mark a neighbor as a Trusted Lender. Their badge appears on all their
        listings and does not change their permissions.
      </p>
      {error && <p role="alert">{error}</p>}
      {status === "LoadingFirstPage" && <p role="status">Loading users…</p>}
      {results.map((user) => (
        <article className="tool-row" key={user._id}>
          <div>
            <h3>{user.displayName}</h3>
            <small>Role: {user.role}</small>{" "}
            {user.trustedLender && <span className="badge">Trusted Lender</span>}
          </div>
          <button
            className="secondary"
            disabled={updatingUser !== null}
            aria-label={
              user.trustedLender
                ? `Remove Trusted Lender badge from ${user.displayName}`
                : `Mark ${user.displayName} as Trusted Lender`
            }
            onClick={() => updateTrust(user._id, !user.trustedLender)}
          >
            {updatingUser === user._id
              ? "Updating lender…"
              : user.trustedLender
                ? "Remove Trusted Lender badge"
                : "Mark as Trusted Lender"}
          </button>
        </article>
      ))}
      {!results.length && status !== "LoadingFirstPage" && <p>No users yet.</p>}
      <More status={status} loadMore={loadMore} />
    </section>
  );
}

export function Admin({ open }: { open: (id: Id<"loans">) => void }) {
  const tools = usePaginatedQuery(api.tools.all, {}, { initialNumItems: 20 });
  const failed = usePaginatedQuery(
    api.automation.failures,
    {},
    { initialNumItems: 20 },
  );
  const workflowFailures = useQuery(api.automation.workflowFailures);
  const moderate = useMutation(api.tools.moderate),
    retry = useMutation(api.automation.retry);
  const [error, setError] = useState("");
  async function act(fn: () => Promise<unknown>) {
    try {
      await fn();
      setError("");
    } catch (e) {
      setError(errorText(e));
    }
  }
  return (
    <>
      <UserTrustManagement />
      <section>
        <h2>Moderation</h2>
        {error && <p role="alert">{error}</p>}
        {tools.results.map((t) => (
          <article className="tool-row" key={t._id}>
            <div>
              <h3>{t.name}</h3>
              <small>Lender: {t.ownerName}</small>
            </div>
            <div className="actions">
              <button
                className="secondary"
                onClick={() => {
                  const reason = t.hidden
                    ? ""
                    : prompt("Why should this listing be hidden?");
                  if (reason !== null)
                    act(() =>
                      moderate({ toolId: t._id, hidden: !t.hidden, reason }),
                    );
                }}
              >
                {t.hidden ? "Restore visibility" : "Hide listing"}
              </button>
            </div>
          </article>
        ))}
        <More status={tools.status} loadMore={tools.loadMore} />
        <h3>Failed deliveries</h3>
        {failed.results.map((e) => (
          <article className="tool-row" key={e._id}>
            <p>
              {e.kind} · {e.lastError}
            </p>
            <button onClick={() => act(() => retry({ id: e._id }))}>
              Retry
            </button>
          </article>
        ))}
        <More status={failed.status} loadMore={failed.loadMore} />
        <h3>Workflow errors</h3>
        {workflowFailures?.map((e) => (
          <p key={e._id}>
            {e.workflow} · {e.message}
          </p>
        ))}
      </section>
      <Requests view="all" open={open} />
    </>
  );
}
