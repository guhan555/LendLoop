import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";
const crons = cronJobs();
crons.interval(
  "refresh availability clock",
  { minutes: 1 },
  internal.clock.tick,
);
crons.interval(
  "dispatch notification outbox",
  { minutes: 1 },
  internal.automation.dispatch,
);
export default crons;
