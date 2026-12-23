import type { ReactNode } from "react";
import type { AccountRef } from "@/lib/analytics/aggregate";
import type { Period, RangeDays } from "@/lib/range";
import type { AccountId } from "@/lib/types";
import { AccountFilter } from "./account-filter";
import { hrefWith } from "./format";
import { FilterRow, RangePicker } from "./range-picker";

/**
 * The one filter row above an analytics page: date range first, then any
 * page-specific filters, then the account picker (when there is more than
 * one account to pick from). Every option is a link that keeps the others.
 */
export function AnalyticsFilters({
  path,
  range,
  period,
  accounts,
  accountId,
  params = {},
  children,
}: {
  path: string;
  range: RangeDays;
  period: Period;
  /** Accounts the picker offers; hidden when there's only one. */
  accounts: AccountRef[];
  accountId: AccountId | null;
  /** Other query params every option keeps, e.g. { metric: "views" }. */
  params?: Record<string, string | undefined>;
  /** Extra filters between the range and the account picker. */
  children?: ReactNode;
}) {
  return (
    <FilterRow period={period}>
      <RangePicker path={path} range={range} params={{ ...params, account: accountId ?? undefined }} />
      {children}
      {accounts.length > 1 ? (
        <AccountFilter
          selectedId={accountId}
          allHref={hrefWith(path, { ...params, range })}
          options={accounts.map((a) => ({
            id: a.id,
            platform: a.platform,
            name: a.name,
            handle: a.handle,
            href: hrefWith(path, { ...params, range, account: a.id }),
          }))}
        />
      ) : null}
    </FilterRow>
  );
}
