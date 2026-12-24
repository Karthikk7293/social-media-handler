import Link from "next/link";
import { Check, Minus } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { FEATURE_TABLE, PLANS, type FeatureValue } from "@/lib/pricing";
import { cn } from "@/lib/utils";

function Cell({ value }: { value: FeatureValue }) {
  if (value === true) {
    return (
      <>
        <Check className="mx-auto size-5 text-accent-text" aria-hidden />
        <span className="sr-only">Included</span>
      </>
    );
  }
  if (value === false) {
    return (
      <>
        <Minus className="mx-auto size-5 text-ink-3" aria-hidden />
        <span className="sr-only">Not included</span>
      </>
    );
  }
  return <span className="text-sm font-medium">{value}</span>;
}

/**
 * Every feature by plan, as a real table. From md up the plan header sticks
 * under the site header while you scroll. Below md the table scrolls sideways
 * with the feature column pinned (no sticky header there: the scroll box
 * would capture it).
 */
export function ComparisonTable() {
  return (
    <div className="-mx-5 overflow-x-auto px-5 md:mx-0 md:overflow-visible md:px-0">
      <table className="w-full min-w-[36rem] table-fixed border-separate border-spacing-0 text-left md:min-w-0">
        <caption className="sr-only">Features included in each plan</caption>
        <colgroup>
          <col className="w-44 md:w-[40%]" />
          {PLANS.map((p) => (
            <col key={p.id} className="md:w-[20%]" />
          ))}
        </colgroup>
        <thead>
          <tr>
            <td className="sticky left-0 z-20 border-b border-line bg-plane md:top-16" />
            {PLANS.map((p) => (
              <th
                key={p.id}
                scope="col"
                className="z-10 border-b border-line bg-plane px-3 pt-4 pb-4 text-center align-bottom md:sticky md:top-16"
              >
                <span className="block text-base font-semibold">{p.name}</span>
                {p.recommended ? <span className="mt-0.5 block text-xs font-medium text-accent-text">Recommended</span> : null}
                <Link
                  href={p.cta.href}
                  className={buttonClass(p.recommended ? "primary" : "secondary", "sm", "mt-3 hidden w-full md:inline-flex")}
                >
                  {p.cta.label}
                  <span className="sr-only">: {p.name} plan</span>
                </Link>
              </th>
            ))}
          </tr>
        </thead>
        {FEATURE_TABLE.map((group) => (
          <tbody key={group.group}>
            <tr>
              <th
                scope="rowgroup"
                colSpan={PLANS.length + 1}
                className="border-b border-line px-0 pt-10 pb-3 text-left text-sm font-semibold tracking-wide text-ink-3 uppercase"
              >
                <span className="sticky left-5 inline-block md:static">{group.group}</span>
              </th>
            </tr>
            {group.rows.map((row) => (
              <tr key={row.label} className="group">
                <th
                  scope="row"
                  className="sticky left-0 z-10 border-b border-line bg-plane py-3.5 pr-4 align-top font-normal group-hover:bg-surface-2 md:static"
                >
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium text-ink">
                    {row.label}
                    {row.soon ? (
                      <span className="rounded-full border border-line bg-surface px-1.5 py-px text-[11px] font-semibold text-ink-2">Soon</span>
                    ) : null}
                  </span>
                  {row.hint ? <span className="mt-0.5 block text-xs text-ink-2">{row.hint}</span> : null}
                </th>
                {PLANS.map((p) => (
                  <td
                    key={p.id}
                    className={cn(
                      "border-b border-line px-3 py-3.5 text-center align-top group-hover:bg-surface-2",
                      p.recommended && "bg-accent-soft/40",
                    )}
                  >
                    <Cell value={row.values[p.id]} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}
