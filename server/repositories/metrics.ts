import "server-only";
import type { Document } from "mongodb";
import { defineCollection } from "../db/client";
import { scopedId, type WorkspaceScope } from "../db/scope";
import type { AccountId, DailyMetric, DateKey } from "../../lib/types";

/**
 * Daily analytics numbers, one document per account per day, per workspace.
 * Same rules as server/repositories/accounts.ts: every function takes a
 * WorkspaceScope first and filters on its workspaceId, and documents never
 * leave this file (callers get DailyMetric values).
 */

/** One account's numbers for one day. _id is metricId(scope, accountId, date). */
export interface MetricDoc extends DailyMetric, Document {
  _id: string;
  workspaceId: string;
  syncedAt: Date;
}

const metrics = defineCollection<MetricDoc>("metrics_daily", [
  { key: { workspaceId: 1, accountId: 1, date: 1 }, name: "workspace_account_date" },
  { key: { workspaceId: 1, platform: 1, date: 1 }, name: "workspace_platform_date" },
]);

export function metricId(scope: WorkspaceScope, accountId: AccountId, date: DateKey): string {
  return scopedId(scope, `${accountId}:${date}`);
}

function toMetric(doc: MetricDoc): DailyMetric {
  return {
    platform: doc.platform,
    accountId: doc.accountId,
    date: doc.date,
    followers: doc.followers ?? null,
    views: doc.views ?? 0,
    reach: doc.reach ?? null,
    engagements: doc.engagements ?? 0,
    likes: doc.likes ?? 0,
    comments: doc.comments ?? 0,
    shares: doc.shares ?? 0,
    postsPublished: doc.postsPublished ?? 0,
  };
}

/** One account's stored days from `since` to `until` (inclusive), oldest first. */
export async function readAccountMetrics(scope: WorkspaceScope, accountId: AccountId, since: DateKey, until: DateKey): Promise<DailyMetric[]> {
  const docs = await (await metrics())
    .find({ workspaceId: scope.workspaceId, accountId, date: { $gte: since, $lte: until } })
    .sort({ date: 1 })
    .toArray();
  return docs.map(toMetric);
}

/** Whether anything has ever been stored for the account. */
export async function hasAccountMetrics(scope: WorkspaceScope, accountId: AccountId): Promise<boolean> {
  return (await (await metrics()).countDocuments({ workspaceId: scope.workspaceId, accountId }, { limit: 1 })) > 0;
}

/** The newest stored day for the account, or null when nothing is stored. */
export async function latestMetricDate(scope: WorkspaceScope, accountId: AccountId): Promise<DateKey | null> {
  const doc = await (await metrics())
    .find({ workspaceId: scope.workspaceId, accountId }, { projection: { date: 1 } })
    .sort({ date: -1 })
    .limit(1)
    .next();
  return doc ? doc.date : null;
}

/**
 * Saves days for one account, replacing the numbers of days already stored.
 * Every document is stamped with this workspace and account, whatever the
 * input says.
 */
export async function upsertAccountMetrics(scope: WorkspaceScope, accountId: AccountId, days: readonly DailyMetric[]): Promise<void> {
  if (days.length === 0) return;
  const syncedAt = new Date();
  await (await metrics()).bulkWrite(
    days.map((m) => ({
      updateOne: {
        filter: { _id: metricId(scope, accountId, m.date), workspaceId: scope.workspaceId },
        update: {
          $set: {
            platform: m.platform,
            date: m.date,
            followers: m.followers,
            views: m.views,
            reach: m.reach,
            engagements: m.engagements,
            likes: m.likes,
            comments: m.comments,
            shares: m.shares,
            postsPublished: m.postsPublished,
            syncedAt,
          },
          $setOnInsert: { workspaceId: scope.workspaceId, accountId },
        },
        upsert: true,
      },
    })),
    { ordered: false },
  );
}

/** Removes an account's stored history (when it's disconnected). */
export async function deleteAccountMetrics(scope: WorkspaceScope, accountId: AccountId): Promise<void> {
  await (await metrics()).deleteMany({ workspaceId: scope.workspaceId, accountId });
}

/** Removes every stored number in the workspace (workspace deletion). */
export async function deleteWorkspaceMetrics(scope: WorkspaceScope): Promise<void> {
  await (await metrics()).deleteMany({ workspaceId: scope.workspaceId });
}
