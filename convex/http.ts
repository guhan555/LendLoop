import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { verify } from "./lib/signing";
import { BodyError, readBoundedBody } from "./lib/httpBody";
const http = httpRouter();
for (const path of [
  "/automation/events/delivered",
  "/automation/reminders/due",
  "/automation/reminders/delivered",
  "/automation/errors",
]) {
  http.route({
    path,
    method: "POST",
    handler: httpAction(async (ctx, request) => {
      const secret = process.env.N8N_TO_CONVEX_SECRET;
      if (!secret) {
        void request.body?.cancel().catch(() => {});
        return new Response("Integration unavailable", { status: 503 });
      }
      let body: string;
      try {
        body = await readBoundedBody(request);
      } catch (error) {
        if (error instanceof BodyError) {
          return new Response(error.message, { status: error.status });
        }
        throw error;
      }
      if (
        !(await verify(
          secret,
          "POST",
          path,
          request.headers.get("x-lendloop-timestamp") ?? "",
          body,
          request.headers.get("x-lendloop-signature") ?? "",
        ))
      )
        return new Response("Unauthorized", { status: 401 });
      // Valid integration calls have a separate global budget, committed even
      // if the subsequent operation is invalid. Invalid signatures create no rows.
      const quota = await ctx.runMutation(internal.automation.allowCallback, {});
      if (!quota.ok) {
        return new Response("Too many automation requests", {
          status: 429,
          headers: { "Retry-After": String(quota.retryAfter) },
        });
      }
      try {
        const data = JSON.parse(body);
        let result;
        if (path === "/automation/events/delivered")
          result = await ctx.runMutation(internal.automation.deliver, {
            eventId: data.eventId,
          });
        else if (path === "/automation/reminders/due")
          result = await ctx.runQuery(internal.reminders.candidates, {
            paginationOpts: { cursor: data.cursor ?? null, numItems: 25 },
            now: Date.now(),
          });
        else if (path === "/automation/reminders/delivered")
          result = await ctx.runMutation(internal.reminders.deliver, {
            loanId: data.loanId,
            kind: data.kind,
            recipientId: data.recipientId,
            date: data.date,
          });
        else
          result = await ctx.runMutation(internal.automation.recordFailure, {
            executionId: data.executionId,
            workflow: data.workflow,
            message: data.message,
          });
        return Response.json(result ?? { ok: true });
      } catch {
        return new Response("Invalid automation operation", { status: 400 });
      }
    }),
  });
}
export default http;
