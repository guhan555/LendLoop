"use client";
import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { deliveryLabel, errorText, eventLabel } from "@/components/ui";
export function Activity() {
  const data = useQuery(api.automation.activity);
  const markRead = useMutation(api.automation.markRead);
  const [readError, setReadError] = useState("");
  const latestNotificationAt = data?.latestNotificationAt ?? 0;
  useEffect(() => {
    if (!latestNotificationAt) return;
    let active = true;
    markRead({ through: latestNotificationAt })
      .then(() => {
        if (active) setReadError("");
      })
      .catch((error) => {
        if (active) setReadError(errorText(error));
      });
    return () => {
      active = false;
    };
  }, [latestNotificationAt, markRead]);
  return (
    <section>
      <h2>Notifications</h2>
      <p>Request updates and mock notifications. Delivery runs through the local n8n workflows.</p>
      {!data && <p role="status">Loading notifications…</p>}
      {readError && (
        <p role="alert">
          Could not mark notifications as read: {readError} Reopen Notifications to try again.
        </p>
      )}
      {data?.events.map((e) => (
        <article className="tool-row" key={e._id}>
          <div>
            <h3>{eventLabel(e.kind)}</h3>
            <p>
              {e.toolName} · {e.startDate} through {e.endDate}
            </p>
          </div>
          <div className="listing-action">
            {e.requestStatus && (
              <span className="badge">Request: {e.requestStatus}</span>
            )}
            <small>{deliveryLabel(e.status)}</small>
          </div>
        </article>
      ))}
      {data?.reminders.map((r) => (
        <p key={r._id}>
          {r.kind} reminder · {r.date} · {r.status}
        </p>
      ))}
      {data && !data.events.length && !data.reminders.length && (
        <p>No messages yet.</p>
      )}
    </section>
  );
}
