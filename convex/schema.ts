import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { category, condition, kind } from "./lib/validators";
const fixture = { fixtureKey: v.optional(v.string()) };
export default defineSchema({
  rateLimits: defineTable({
    key: v.string(),
    tokens: v.number(),
    updatedAt: v.number(),
  }).index("by_key", ["key"]),
  clock: defineTable({ now: v.number() }),
  users: defineTable({
    tokenIdentifier: v.string(),
    clerkId: v.string(),
    displayName: v.string(),
    role: v.union(v.literal("user"), v.literal("admin")),
    trustedLender: v.optional(v.boolean()),
    trustedLenderChangedAt: v.optional(v.number()),
    trustedLenderChangedBy: v.optional(v.id("users")),
    lastNotificationReadAt: v.optional(v.number()),
    ...fixture,
  })
    .index("by_token", ["tokenIdentifier"])
    .index("by_clerk", ["clerkId"])
    .index("by_fixture", ["fixtureKey"]),
  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category,
    condition,
    description: v.string(),
    status: v.union(
      v.literal("active"),
      v.literal("retiring"),
      v.literal("inactive"),
    ),
    hidden: v.boolean(),
    hiddenReason: v.optional(v.string()),
    updatedAt: v.number(),
    ...fixture,
  })
    .index("by_owner", ["ownerId"])
    .index("by_status_category", ["status", "category"])
    .index("by_fixture", ["fixtureKey"]),
  borrowRequests: defineTable({
    toolId: v.id("tools"),
    ownerId: v.id("users"),
    borrowerId: v.id("users"),
    startDate: v.string(),
    endDate: v.string(),
    status: v.union(
      v.literal("pending"),
      v.literal("approved"),
      v.literal("declined"),
      v.literal("cancelled"),
    ),
    reason: v.optional(v.string()),
    decidedBy: v.optional(v.id("users")),
    updatedAt: v.number(),
    ...fixture,
  })
    .index("by_tool_status", ["toolId", "status"])
    .index("by_owner", ["ownerId"])
    .index("by_borrower", ["borrowerId"])
    .index("by_fixture", ["fixtureKey"]),
  loans: defineTable({
    requestId: v.id("borrowRequests"),
    toolId: v.id("tools"),
    ownerId: v.id("users"),
    borrowerId: v.id("users"),
    startDate: v.string(),
    endDate: v.string(),
    status: v.union(
      v.literal("open"),
      v.literal("cancelled"),
      v.literal("returned"),
    ),
    ownerConfirmedAt: v.optional(v.number()),
    borrowerConfirmedAt: v.optional(v.number()),
    returnedAt: v.optional(v.number()),
    cancelledAt: v.optional(v.number()),
    cancelledBy: v.optional(v.id("users")),
    reason: v.optional(v.string()),
    ...fixture,
  })
    .index("by_tool_status", ["toolId", "status"])
    .index("by_request", ["requestId"])
    .index("by_status_end", ["status", "endDate"])
    .index("by_owner", ["ownerId"])
    .index("by_borrower", ["borrowerId"])
    .index("by_fixture", ["fixtureKey"]),
  automationEvents: defineTable({
    eventKey: v.string(),
    kind,
    recipientId: v.id("users"),
    requestId: v.id("borrowRequests"),
    loanId: v.optional(v.id("loans")),
    toolName: v.string(),
    startDate: v.string(),
    endDate: v.string(),
    status: v.union(
      v.literal("pending"),
      v.literal("delivered"),
      v.literal("failed"),
    ),
    attempts: v.number(),
    nextAttemptAt: v.number(),
    leaseUntil: v.optional(v.number()),
    deliveredAt: v.optional(v.number()),
    lastError: v.optional(v.string()),
  })
    .index("by_key", ["eventKey"])
    .index("by_status_next", ["status", "nextAttemptAt"])
    .index("by_recipient", ["recipientId"])
    .index("by_loan", ["loanId"])
    .index("by_request", ["requestId"]),
  reminders: defineTable({
    loanId: v.id("loans"),
    recipientId: v.id("users"),
    date: v.string(),
    kind: v.union(v.literal("handoff"), v.literal("overdue")),
    status: v.union(v.literal("sent"), v.literal("skipped")),
    sentAt: v.optional(v.number()),
  })
    .index("by_key", ["loanId", "kind", "recipientId", "date"])
    .index("by_loan", ["loanId"])
    .index("by_recipient", ["recipientId"]),
  automationFailures: defineTable({
    executionId: v.string(),
    workflow: v.string(),
    message: v.string(),
    recordedAt: v.number(),
  }).index("by_execution", ["executionId"]),
});
