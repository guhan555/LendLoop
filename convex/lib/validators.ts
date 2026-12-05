import { v } from "convex/values";
export const category = v.union(
  v.literal("power-tools"),
  v.literal("garden"),
  v.literal("kitchen"),
  v.literal("camping"),
  v.literal("other"),
);
export const condition = v.union(
  v.literal("excellent"),
  v.literal("good"),
  v.literal("fair"),
);
export const kind = v.union(
  v.literal("request.created"),
  v.literal("request.approved"),
  v.literal("request.declined"),
  v.literal("request.cancelled"),
  v.literal("loan.cancelled"),
  v.literal("loan.handoff"),
  v.literal("loan.returned"),
);
