import test from "node:test";
import assert from "node:assert/strict";
import {
  bucketize,
  combineDays,
  compareTotals,
  csvCell,
  dataMix,
  demoFixHref,
  fillDays,
  rankTopPosts,
  reportCsv,
  reportFilename,
  summarize,
  sumTotals,
  toCsv,
  toDayPoints,
  type DayPoint,
} from "../lib/analytics/aggregate.ts";
import { settleWithLimit } from "../lib/analytics/settle.ts";
import { DEMO_HISTORY_DAYS, demoDailyMetrics, demoSeries, demoTopPosts, demoWindow } from "../server/demo/analytics.ts";
import { DEMO_ACCOUNT_LIST, DEMO_ACCOUNTS } from "../server/demo/workspace.ts";
import { addDays, daysBetween } from "../lib/range.ts";
import type { DailyMetric, TopPost } from "../lib/types.ts";

const TODAY = new Date("2026-12-23T10:00:00Z");
const NUMERIC = ["views", "engagements", "likes", "comments", "shares", "postsPublished"] as const;

function metric(date: string, values: Partial<DailyMetric> = {}): DailyMetric {
  return {
    platform: "instagram",
    accountId: "instagram:1",
    date,
    followers: null,
    views: 0,
    reach: null,
    engagements: 0,
    likes: 0,
    comments: 0,
    shares: 0,
    postsPublished: 0,
    ...values,
  };
}

/* ---------- Demo data ---------- */

test("demo series is deterministic for the same day", () => {
  for (const account of DEMO_ACCOUNT_LIST) {
    assert.deepEqual(demoDailyMetrics(account, TODAY), demoDailyMetrics(account, new Date("2026-12-23T23:59:00Z")));
  }
});

test("demo series covers every day of the window, ending yesterday, stamped with the account", () => {
  const { since, until } = demoWindow(TODAY);
  assert.equal(until, "2026-12-22");
  const expected = daysBetween(since, until);
  assert.equal(expected.length, DEMO_HISTORY_DAYS);
  for (const account of DEMO_ACCOUNT_LIST) {
    const series = demoDailyMetrics(account, TODAY);
    assert.deepEqual(
      series.map((m) => m.date),
      expected,
    );
    assert.ok(series.every((m) => m.accountId === account.id && m.platform === account.platform));
  }
});

test("demo numbers are non-negative, whole, and internally consistent", () => {
  for (const account of DEMO_ACCOUNT_LIST) {
    for (const m of demoDailyMetrics(account, TODAY)) {
      for (const key of NUMERIC) {
        assert.ok(Number.isInteger(m[key]) && m[key] >= 0, `${account.id} ${m.date} ${key}=${m[key]}`);
      }
      assert.ok(m.followers !== null && m.followers > 0);
      assert.ok(m.likes + m.comments + m.shares <= m.engagements, `${account.id} ${m.date} interactions exceed engagements`);
      assert.ok(m.postsPublished <= 2);
      if (account.platform === "youtube" || account.platform === "x") assert.equal(m.reach, null);
      else assert.ok(m.reach !== null && m.reach > 0 && m.reach <= m.views);
    }
  }
});

test("demo followers grow steadily with only occasional dips, ending at the account's audience", () => {
  for (const account of DEMO_ACCOUNT_LIST) {
    const followers = demoDailyMetrics(account, TODAY).map((m) => m.followers as number);
    let ups = 0;
    for (let i = 1; i < followers.length; i++) if (followers[i] >= followers[i - 1]) ups++;
    assert.ok(ups / (followers.length - 1) >= 0.85, `${account.id}: only ${ups} non-decreasing days`);
    assert.ok(followers.at(-1)! > followers[0], `${account.id} should grow`);
    assert.equal(followers.at(-1), account.baseFollowers);
  }
});

test("demo engagement rate stays near the account's typical rate", () => {
  for (const account of DEMO_ACCOUNT_LIST) {
    const totals = sumTotals(toDayPoints(demoDailyMetrics(account, TODAY)));
    const rate = totals.engagementRate as number;
    assert.ok(rate > account.engagementRate * 0.8 && rate < account.engagementRate * 1.4, `${account.id}: rate ${rate}`);
  }
});

test("a day's posting doesn't change when the window moves, and accounts differ", () => {
  const a = demoDailyMetrics(DEMO_ACCOUNTS.instagram, TODAY);
  const b = demoDailyMetrics(DEMO_ACCOUNTS.instagram, new Date("2026-12-24T10:00:00Z"));
  const byDate = new Map(b.map((m) => [m.date, m.postsPublished]));
  for (const m of a.slice(1)) assert.equal(byDate.get(m.date), m.postsPublished, m.date);

  const leafLab = DEMO_ACCOUNT_LIST.find((x) => x.id === "instagram:demo-leaflab");
  assert.ok(leafLab);
  const other = demoDailyMetrics(leafLab, TODAY);
  assert.notDeepEqual(
    other.map((m) => m.views),
    a.map((m) => m.views),
  );
});

test("demoSeries slices the window", () => {
  const series = demoSeries(DEMO_ACCOUNTS.facebook, "2026-12-01", "2026-12-10", TODAY);
  assert.equal(series.length, 10);
  assert.equal(series[0].date, "2026-12-01");
});

test("demo top posts are ranked, recent and belong to the account", () => {
  for (const account of DEMO_ACCOUNT_LIST) {
    const posts = demoTopPosts(account, 6, TODAY);
    assert.equal(posts.length, 6);
    const score = (p: TopPost) => p.likes + p.comments + (p.shares ?? 0);
    for (let i = 1; i < posts.length; i++) assert.ok(score(posts[i - 1]) >= score(posts[i]));
    for (const p of posts) {
      assert.equal(p.accountId, account.id);
      assert.equal(p.thumbnailUrl, null);
      const age = (TODAY.getTime() - new Date(p.publishedAt).getTime()) / 86_400_000;
      assert.ok(age > 0 && age <= 29, `${p.id} is ${age} days old`);
    }
  }
  assert.deepEqual(demoTopPosts(DEMO_ACCOUNTS.x, 6, TODAY), demoTopPosts(DEMO_ACCOUNTS.x, 6, TODAY));
  assert.notEqual(demoTopPosts(DEMO_ACCOUNT_LIST[1], 1, TODAY)[0].text, demoTopPosts(DEMO_ACCOUNT_LIST[0], 1, TODAY)[0].text);
});

/* ---------- Aggregation ---------- */

test("fillDays adds empty days for gaps and ignores other accounts", () => {
  const filled = fillDays(
    { id: "instagram:1", platform: "instagram" },
    [metric("2026-12-01", { views: 10, followers: 100 }), metric("2026-12-03", { views: 30 }), metric("2026-12-02", { accountId: "instagram:2", views: 99 })],
    "2026-12-01",
    "2026-12-04",
  );
  assert.deepEqual(
    filled.map((d) => [d.date, d.views, d.followers]),
    [
      ["2026-12-01", 10, 100],
      ["2026-12-02", 0, null],
      ["2026-12-03", 30, null],
      ["2026-12-04", 0, null],
    ],
  );
  assert.ok(filled.every((d) => d.accountId === "instagram:1"));
});

test("combineDays sums flows and carries follower counts over gaps", () => {
  const days = ["2026-12-01", "2026-12-02", "2026-12-03"];
  const a = [metric(days[0], { followers: 100, views: 10, reach: 5 }), metric(days[2], { followers: 110, views: 30 })];
  const b = [
    metric(days[1], { accountId: "x:2", platform: "x", followers: 50, views: 7, engagements: 2 }),
    metric(days[2], { accountId: "x:2", platform: "x", followers: 52, views: 3 }),
  ];
  const combined = combineDays([a, b], days);
  assert.deepEqual(
    combined.map((d) => d.views),
    [10, 7, 33],
  );
  // a carries 100 into day 2; b is back-filled with its first known value on day 1.
  assert.deepEqual(
    combined.map((d) => d.followers),
    [150, 150, 162],
  );
  assert.deepEqual(
    combined.map((d) => d.reach),
    [5, null, null],
  );
  assert.equal(combined[1].engagements, 2);
  assert.deepEqual(combineDays([], days)[0].followers, null);
});

test("totals, follower change and deltas against the previous period", () => {
  const previous: DayPoint[] = toDayPoints([metric("2026-11-29", { followers: 1000, views: 200, engagements: 10 }), metric("2026-11-30", { followers: 1010, views: 200, engagements: 10 })]);
  const current: DayPoint[] = toDayPoints([
    metric("2026-12-01", { followers: 1020, views: 250, engagements: 20, likes: 15, comments: 3, shares: 2, postsPublished: 1 }),
    metric("2026-12-02", { followers: 1060, views: 250, engagements: 30, likes: 20, comments: 5, shares: 5 }),
  ]);
  const { totals, previousTotals, changes } = summarize(current, previous);
  assert.equal(totals.views, 500);
  assert.equal(totals.engagements, 50);
  assert.equal(totals.likes, 35);
  assert.equal(totals.postsPublished, 1);
  assert.equal(totals.engagementRate, 0.1);
  assert.equal(totals.followersStart, 1010, "starts at the end of the previous period");
  assert.equal(totals.followersEnd, 1060);
  assert.equal(totals.followersChange, 50);
  assert.equal(previousTotals.followersChange, 10);
  assert.equal(changes.views, 0.25);
  assert.equal(changes.engagements, 1.5);
  assert.ok(Math.abs((changes.engagementRate as number) - 0.05) < 1e-12, "rate change is in points");
  assert.ok(Math.abs((changes.followers as number) - 50 / 1010) < 1e-12);
  assert.equal(changes.reach, null);
});

test("changes are null when there is nothing to compare with", () => {
  const empty = sumTotals([]);
  assert.equal(empty.engagementRate, null);
  assert.equal(empty.followersEnd, null);
  const some = sumTotals(toDayPoints([metric("2026-12-01", { views: 5 })]));
  const changes = compareTotals(some, empty);
  assert.equal(changes.views, null);
  assert.equal(changes.engagementRate, null);
  assert.equal(changes.followers, null);
});

test("dataMix labels live, demo and mixed totals", () => {
  assert.equal(dataMix([{ live: true }, { live: true }]), "live");
  assert.equal(dataMix([{ live: false }]), "demo");
  assert.equal(dataMix([{ live: true }, { live: false }]), "mixed");
});

test("bucketize sums flows and keeps the last level", () => {
  assert.deepEqual(bucketize([1, 2, 3], 12, "sum"), [1, 2, 3]);
  assert.deepEqual(bucketize([1, 2, 3, 4, 5, 6], 3, "sum"), [3, 7, 11]);
  assert.deepEqual(bucketize([1, null, 3, null, null, null], 3, "last"), [1, 3, null]);
});

test("rankTopPosts orders by engagement, then recency, and limits", () => {
  const post = (id: string, likes: number, publishedAt: string): TopPost => ({
    id,
    platform: "instagram",
    accountId: "instagram:1",
    text: id,
    url: null,
    thumbnailUrl: null,
    publishedAt,
    views: null,
    likes,
    comments: 0,
    shares: null,
  });
  const ranked = rankTopPosts([post("a", 5, "2026-12-01"), post("b", 9, "2026-12-01"), post("c", 5, "2026-12-05")], 2);
  assert.deepEqual(
    ranked.map((p) => p.id),
    ["b", "c"],
  );
});

/* ---------- CSV ---------- */

test("csv cells quote commas, quotes and newlines", () => {
  assert.equal(csvCell("plain"), "plain");
  assert.equal(csvCell("a,b"), '"a,b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell("line\nbreak"), '"line\nbreak"');
  assert.equal(csvCell("cr\rhere"), '"cr\rhere"');
  assert.equal(csvCell(null), "");
  assert.equal(csvCell(undefined), "");
  assert.equal(csvCell(Number.NaN), "");
  assert.equal(csvCell(0.0523), "0.0523");
});

test("csv cells defuse spreadsheet formulas but keep numbers numeric", () => {
  assert.equal(csvCell("=SUM(A1:A9)"), "'=SUM(A1:A9)");
  assert.equal(csvCell("+1 555"), "'+1 555");
  assert.equal(csvCell("-2+3"), "'-2+3");
  assert.equal(csvCell("@cmd"), "'@cmd");
  assert.equal(csvCell("\t=1"), "'\t=1");
  assert.equal(csvCell('=HYPERLINK("http://x","y")'), `"'=HYPERLINK(""http://x"",""y"")"`);
  assert.equal(csvCell(-12), "-12");
  assert.equal(csvCell("a=b"), "a=b");
});

test("csv cells also defuse a leading line break and full-width formula signs", () => {
  assert.equal(csvCell("\r=1"), `"'\r=1"`);
  assert.equal(csvCell("\n=1"), `"'\n=1"`);
  assert.equal(csvCell("\uFF1DSUM(A1)"), "'\uFF1DSUM(A1)");
  assert.equal(csvCell("\uFF0B1"), "'\uFF0B1");
  assert.equal(csvCell("\uFF0D1"), "'\uFF0D1");
  assert.equal(csvCell("\uFF20cmd"), "'\uFF20cmd");
  assert.equal(csvCell("Leaf \uFF1D Lab"), "Leaf \uFF1D Lab");
});

test("toCsv joins rows with CRLF and ends with a newline", () => {
  assert.equal(
    toCsv([
      ["a", 1],
      ["b,c", null],
    ]),
    'a,1\r\n"b,c",\r\n',
  );
});

test("reportCsv writes one row per account per day, ordered by date", () => {
  const days = ["2026-12-01", "2026-12-02"];
  const csv = reportCsv([
    {
      platform: "instagram",
      accountId: "instagram:1",
      accountName: "Shop, main",
      live: true,
      series: days.map((d, i) => metric(d, { views: 100 * (i + 1), engagements: 5, followers: 10 })),
    },
    {
      platform: "x",
      accountId: "x:9",
      accountName: "=evil()",
      live: false,
      series: days.map((d) => metric(d, { platform: "x", accountId: "x:9", views: 0 })),
    },
  ]);
  const lines = csv.trimEnd().split("\r\n");
  assert.equal(
    lines[0],
    "date,platform,account_id,account_name,followers,views,reach,engagements,likes,comments,shares,posts_published,engagement_rate,data_source",
  );
  assert.equal(lines.length, 5);
  assert.equal(lines[1], '2026-12-01,instagram,instagram:1,"Shop, main",10,100,,5,0,0,0,0,0.05,live');
  assert.equal(lines[2], "2026-12-01,x,x:9,'=evil(),,0,,0,0,0,0,0,,demo");
  assert.ok(lines[3].startsWith("2026-12-02,instagram"));
});

test("report file names say what's in them and when numbers are demo", () => {
  const period = { since: "2026-11-23", until: addDays("2026-11-23", 29) };
  assert.equal(reportFilename("all", period, false), "social-report-all-2026-11-23-to-2026-12-22.csv");
  assert.equal(reportFilename("instagram", period, true), "social-report-instagram-2026-11-23-to-2026-12-22-demo.csv");
  assert.equal(
    reportFilename("instagram", period, true, "Leaf Lab: Workshops!"),
    "social-report-instagram-leaf-lab-workshops-2026-11-23-to-2026-12-22-demo.csv",
  );
});

/* ---------- Demo badge links ---------- */

test("demo badges send each viewer to their next step", () => {
  // Not connected yet: connect an account, whoever you are.
  assert.equal(demoFixHref("instagram", "not-connected", false), "/accounts?connect=1");
  assert.equal(demoFixHref("instagram", "not-connected", true), "/accounts?connect=1");
  // The app isn't set up: everyone may open Setup. The app is live and this is a demo visitor: sign in.
  assert.equal(demoFixHref("facebook", "demo", true), "/setup");
  assert.equal(demoFixHref("facebook", "demo", false), "/login");
  // Missing keys (or X reads switched off): admins go to that platform on Setup, members to Accounts.
  assert.equal(demoFixHref("youtube", "needs-app-keys", true), "/setup#youtube");
  assert.equal(demoFixHref("youtube", "needs-app-keys", false), "/accounts");
  assert.equal(demoFixHref("x", "connected", true), "/setup#x");
  assert.equal(demoFixHref("x", "connected", false), "/accounts");
  for (const state of ["demo", "needs-app-keys", "not-connected", "connected"] as const) {
    assert.ok(!demoFixHref("x", state, true).startsWith("/settings"), "Setup moved from /settings to /setup");
  }
});

/* ---------- Background job pool ---------- */

test("settleWithLimit keeps input order, captures failures and caps concurrency", async () => {
  let running = 0;
  let peak = 0;
  const results = await settleWithLimit([30, 5, 20, 1, 10, 2], 2, async (ms, i) => {
    running++;
    peak = Math.max(peak, running);
    await new Promise((resolve) => setTimeout(resolve, ms));
    running--;
    if (i === 3) throw new Error("boom");
    return ms * 2;
  });
  assert.equal(peak, 2);
  assert.deepEqual(
    results.map((r) => (r.status === "fulfilled" ? r.value : (r.reason as Error).message)),
    [60, 10, 40, "boom", 20, 4],
  );
  assert.deepEqual(await settleWithLimit([], 4, async () => 1), []);
  assert.deepEqual(
    (await settleWithLimit([1, 2], 0, async (n) => n)).map((r) => r.status),
    ["fulfilled", "fulfilled"],
  );
});
