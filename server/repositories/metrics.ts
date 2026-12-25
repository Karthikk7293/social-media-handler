import "server-only";
import type { Document } from "mongodb";
import { defineCollection } from "../db/client";
import { scopedId, type WorkspaceScope } from "../db/scope";
import type { AccountId, DailyMetric } from "../../lib/types";

/** One account's numbers for one day. _id is scopedId(scope, `${accountId}:${date}`). */
export interface MetricDoc extends DailyMetric, Document {
  _id: string;
  workspaceId: string;
  syncedAt: Date;
}

export const metricsCollection = defineCollection<MetricDoc>("metrics_daily", [
  { key: { workspaceId: 1, accountId: 1, date: 1 }, name: "workspace_account_date" },
  { key: { workspaceId: 1, platform: 1, date: 1 }, name: "workspace_platform_date" },
]);

export function metricId(scope: WorkspaceScope, accountId: AccountId, date: string): string {
  return scopedId(scope, `${accountId}:${date}`);
}

/** Removes an account's stored history (when it's disconnected). */
export async function deleteAccountMetrics(scope: WorkspaceScope, accountId: AccountId): Promise<void> {
  await (await metricsCollection()).deleteMany({ workspaceId: scope.workspaceId, accountId });
}

/** Removes every stored number in the workspace (workspace deletion). */
export async function deleteWorkspaceMetrics(scope: WorkspaceScope): Promise<void> {
  await (await metricsCollection()).deleteMany({ workspaceId: scope.workspaceId });
}
