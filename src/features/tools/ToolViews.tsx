"use client";
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, usePaginatedQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import { label, errorText, More } from "@/components/ui";
import { SignInButton } from "@clerk/nextjs";
import { TOOL_CATEGORIES } from "@/lib/constants";
import { clerkConfigured } from "@/providers/AppProviders";
import { BorrowForm } from "@/features/requests/RequestViews";
type Category = Doc<"tools">["category"];
export function PublicBoard() {
  const { results, status, loadMore } = usePaginatedQuery(
    api.tools.publicCatalog,
    {},
    { initialNumItems: 20 },
  );
  return (
    <>
      <header className="hero">
        <h1>
          Borrow what you need.
          <br />
          Lend what you don’t.
        </h1>
        <p>
          Your neighborhood has more to share than you think. Find a tool for
          your next small project.
        </p>
        {clerkConfigured ? (
          <SignInButton mode="modal">
            <button>Sign in to lend or borrow</button>
          </SignInButton>
        ) : (
          <p className="notice">
            Browsing is ready. Configure your Clerk development keys to lend or
            borrow.
          </p>
        )}
      </header>
      <section>
        <h2>Available in the neighborhood</h2>
        {status === "LoadingFirstPage" ? (
          <p role="status">Loading tools…</p>
        ) : (
          <div className="tool-list">
            {results.map((t, i) => (
              <article className="tool-row" key={t.name + i}>
                <h3>{t.name}</h3>
                <span>{label(t.category)}</span>
              </article>
            ))}
          </div>
        )}
        {results.length === 0 && status !== "LoadingFirstPage" && (
          <p>
            No tools available yet. Run the sample data seed or add your first
            listing after sign-in.
          </p>
        )}
        <More status={status} loadMore={loadMore} />
      </section>
    </>
  );
}
function ToolForm({ tool, done }: { tool?: Doc<"tools">; done: () => void }) {
  const save = useMutation(api.tools.save);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      await save({
        toolId: tool?._id,
        name: String(data.get("name")),
        category: data.get("category") as Category,
        condition: data.get("condition") as Doc<"tools">["condition"],
        description: String(data.get("description")),
      });
      done();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="panel form-grid" onSubmit={submit}>
      <h2>{tool ? "Edit listing" : "Share a tool"}</h2>
      <label>
        Tool name
        <input name="name" required maxLength={100} defaultValue={tool?.name} />
      </label>
      <label>
        Category
        <select name="category" defaultValue={tool?.category}>
          {TOOL_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {label(c)}
            </option>
          ))}
        </select>
      </label>
      <label>
        Condition
        <select name="condition" defaultValue={tool?.condition ?? "good"}>
          {["excellent", "good", "fair"].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        Description
        <textarea
          name="description"
          required
          maxLength={500}
          rows={3}
          defaultValue={tool?.description}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button disabled={busy}>{busy ? "Saving…" : "Save listing"}</button>
        <button type="button" className="secondary" onClick={done}>
          Cancel
        </button>
      </div>
    </form>
  );
}
export function Catalog() {
  const [category, setCategory] = useState<Category | undefined>();
  const { results, status, loadMore } = usePaginatedQuery(
    api.tools.catalog,
    { category },
    { initialNumItems: 20 },
  );
  const me = useQuery(api.users.me);
  const [selected, setSelected] = useState<Id<"tools"> | null>(null);
  return (
    <section>
      <div className="section-heading">
        <h2>Find your next tool</h2>
        <label>
          Category{" "}
          <select
            value={category ?? ""}
            onChange={(e) =>
              setCategory((e.target.value as Category) || undefined)
            }
          >
            <option value="">All categories</option>
            {TOOL_CATEGORIES.map((c) => (
              <option value={c} key={c}>
                {label(c)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p>
        Availability below is for today. Owners confirm the dates you request.
      </p>
      {status === "LoadingFirstPage" && <p role="status">Loading…</p>}
      <div className="tool-list">
        {results.map((t) => (
          <article key={t._id} className="listing">
            <div>
              <span className="category">{label(t.category)}</span>
              <h3>{t.name}</h3>
              <p>{t.description}</p>
              <small>
                {t.ownerName} · {t.condition}
                {t.ownerTrustedLender && (
                  <>{" "}<span className="badge">Trusted Lender</span></>
                )}
              </small>
            </div>
            <div className="listing-action">
              <span className="badge">{label(t.availability)}</span>
              {t.ownerId !== me?._id ? (
                <button
                  className="secondary"
                  onClick={() => setSelected(selected === t._id ? null : t._id)}
                >
                  Request to borrow
                </button>
              ) : (
                <small>Your tool</small>
              )}
            </div>
            {selected === t._id && (
              <BorrowForm id={t._id} done={() => setSelected(null)} />
            )}
          </article>
        ))}
      </div>
      {!results.length && status !== "LoadingFirstPage" && (
        <p>No tools in this category yet.</p>
      )}
      <More status={status} loadMore={loadMore} />
    </section>
  );
}
export function Listings() {
  const { results, status, loadMore } = usePaginatedQuery(
    api.tools.mine,
    {},
    { initialNumItems: 20 },
  );
  const deactivate = useMutation(api.tools.deactivate),
    reactivate = useMutation(api.tools.reactivate);
  const [editing, setEditing] = useState<Doc<"tools"> | null | undefined>();
  const [error, setError] = useState("");
  async function act(fn: () => Promise<unknown>) {
    try {
      setError("");
      await fn();
    } catch (e) {
      setError(errorText(e));
    }
  }
  return (
    <section>
      <div className="section-heading">
        <h2>My listings</h2>
        <button onClick={() => setEditing(null)}>List a tool</button>
      </div>
      {editing !== undefined && (
        <ToolForm
          tool={editing ?? undefined}
          done={() => setEditing(undefined)}
        />
      )}
      <p>
        Stopping now cancels unconfirmed reservations. Finishing current loans
        honors them. Both options decline pending requests and stop new
        requests.
      </p>
      {error && <p role="alert">{error}</p>}
      {results.map((t) => (
        <article className="listing" key={t._id}>
          <div>
            <h3>{t.name}</h3>
            <p>
              {label(t.category)} · {t.status}
              {t.hidden ? " · hidden by admin" : ""}
            </p>
            {t.hiddenReason && <p>{t.hiddenReason}</p>}
          </div>
          <div className="actions">
            <button className="secondary" onClick={() => setEditing(t)}>
              Edit
            </button>
            {t.status === "active" ? (
              <>
                <button
                  className="secondary"
                  onClick={() =>
                    act(() => deactivate({ toolId: t._id, mode: "finish" }))
                  }
                >
                  Finish current loans
                </button>
                <button
                  className="danger"
                  onClick={() =>
                    act(() => deactivate({ toolId: t._id, mode: "now" }))
                  }
                >
                  Stop lending now
                </button>
              </>
            ) : (
              !t.hidden && (
                <button
                  onClick={() => act(() => reactivate({ toolId: t._id }))}
                >
                  Reactivate
                </button>
              )
            )}
          </div>
        </article>
      ))}
      {!results.length && <p>No listings yet. Share a tool to get started.</p>}
      <More status={status} loadMore={loadMore} />
    </section>
  );
}
