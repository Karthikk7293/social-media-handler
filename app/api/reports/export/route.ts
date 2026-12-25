import type { NextRequest } from "next/server";
import { z } from "zod";
import { reportCsv, reportFilename } from "@/lib/analytics/aggregate";
import { getReport } from "@/server/services/analytics";
import { authorize, UnauthorizedError } from "@/server/auth/session";
import type { RangeDays } from "@/lib/range";

const Query = z.object({
  range: z.enum(["7", "30", "90"]).default("30"),
  platform: z.enum(["all", "instagram", "facebook", "youtube", "x"]).default("all"),
  // `${platform}:${externalId}`; checked against the accounts in scope by the service.
  account: z
    .string()
    .max(200)
    .regex(/^(instagram|facebook|youtube|x):[^\s]+$/)
    .optional(),
});

/**
 * GET /api/reports/export?range=30&platform=all&account=...
 * The report's daily numbers as CSV: one row per account per day. Accounts
 * whose platform isn't live export demo numbers, and the file name says so.
 */
export async function GET(request: NextRequest) {
  try {
    await authorize();
  } catch (err) {
    if (err instanceof UnauthorizedError) return Response.json({ error: err.message }, { status: 401 });
    throw err;
  }

  const sp = request.nextUrl.searchParams;
  const parsed = Query.safeParse({
    range: sp.get("range") ?? undefined,
    platform: sp.get("platform") ?? undefined,
    account: sp.get("account") || undefined,
  });
  if (!parsed.success) {
    return Response.json({ error: "Use range=7|30|90, platform=all|instagram|facebook|youtube|x and an optional account id." }, { status: 400 });
  }

  const { range, platform, account } = parsed.data;
  const report = await getReport(Number(range) as RangeDays, platform, account ?? null);
  const sections = report.groups.flatMap((g) =>
    g.accounts.map((s) => ({
      platform: s.account.platform,
      accountId: s.account.id,
      accountName: s.account.name,
      live: s.source.live,
      series: s.current,
    })),
  );
  const csv = reportCsv(sections);
  const filename = reportFilename(platform, report.period, report.mix !== "live", report.account?.name);

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
