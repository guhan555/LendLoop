"use client";
import { useState } from "react";
import { useMutation, useQuery, usePaginatedQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { errorText, More } from "./ui";
import { Requests } from "@/features/requests/RequestViews";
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
      <section>
        <h2>Moderation</h2>
        {error && <p role="alert">{error}</p>}
        {tools.results.map((t) => (
          <article className="tool-row" key={t._id}>
            <h3>{t.name}</h3>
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
