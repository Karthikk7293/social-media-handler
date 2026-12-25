import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PERIODS,
  SCOPES,
  accountsIn,
  areaPath,
  dateTickIndexes,
  dayLabel,
  dayOf,
  followersOn,
  formatCompact,
  formatCount,
  formatRate,
  formatTick,
  layoutChart,
  linePath,
  nearestIndex,
  niceScale,
  percentChange,
  pointChange,
  seriesFor,
  summaryFor,
} from "../components/demo/growth-data.ts";
import type { Platform } from "../components/demo/platforms.tsx";

const PLATFORMS: Platform[] = ["instagram", "facebook", "youtube", "x"];

test("the sample window ends on Mar 22 and needs no year", () => {
  assert.equal(dayLabel(0), "Mar 22");
  assert.equal(dayLabel(21), "Mar 1");
  assert.equal(dayLabel(22), "Feb 28");
  assert.equal(dayLabel(80), "Jan 1");
  assert.equal(dayLabel(81), "Dec 31");
  assert.equal(dayLabel(89), "Dec 23");
  const thirty = seriesFor("all", 30);
  assert.equal(thirty.length, 30);
  assert.equal(thirty[0].label, "Feb 21");
  assert.equal(thirty.at(-1)?.label, "Mar 22");
  assert.equal(thirty.at(-1)?.previousLabel, "Feb 20", "the same day of the previous 30 days");
});

test("the sample data is deterministic and All is the sum of the platforms", () => {
  for (const period of PERIODS) {
    assert.deepEqual(seriesFor("all", period), seriesFor("all", period));
    for (const day of seriesFor("all", period)) {
      const sum = PLATFORMS.reduce((total, platform) => total + dayOf(platform, day.daysAgo).views, 0);
      assert.equal(day.value, sum);
    }
  }
  assert.equal(
    followersOn("all", 0),
    PLATFORMS.reduce((total, platform) => total + followersOn(platform, 0), 0),
  );
  assert.equal(accountsIn("all"), 5);
  assert.equal(accountsIn("instagram"), 2);
});

test("the sample numbers stay plausible", () => {
  assert.equal(formatCompact(followersOn("all", 0)), "38.2K");
  assert.equal(formatCompact(followersOn("instagram", 0)), "21.6K");
  assert.equal(formatCompact(followersOn("facebook", 0)), "9.7K");
  assert.equal(formatCompact(followersOn("youtube", 0)), "4.3K");
  assert.equal(formatCompact(followersOn("x", 0)), "2.6K");
  for (const day of seriesFor("all", 90)) {
    assert.ok(day.value >= 15_000 && day.value <= 31_000, `${day.label}: ${day.value} views`);
  }
  for (const scope of SCOPES) {
    for (const period of PERIODS) {
      const summary = summaryFor(scope, period);
      assert.ok(summary.rate >= 0.02 && summary.rate <= 0.06, `${scope} ${period}: ${summary.rate}`);
      assert.ok(Math.abs(summary.viewsChange) < 0.8, `${scope} ${period}: views ${summary.viewsChange}`);
      assert.ok(Math.abs(summary.followersChange) < 0.5, `${scope} ${period}: followers ${summary.followersChange}`);
      for (const day of seriesFor(scope, period)) assert.ok(day.value > 0 && day.previous > 0);
    }
  }
  // Not every delta is good news: the demo shows both colours.
  const directions = new Set(
    SCOPES.flatMap((scope) => PERIODS.map((period) => percentChange(summaryFor(scope, period).viewsChange).direction)),
  );
  assert.ok(directions.has("up") && directions.has("down"));
});

test("numbers are formatted the way the cards and tooltip show them", () => {
  assert.equal(formatCount(24318), "24,318");
  assert.equal(formatCount(940), "940");
  assert.equal(formatCompact(940), "940");
  assert.equal(formatCompact(38_221), "38.2K");
  assert.equal(formatCompact(621_300), "621.3K");
  assert.equal(formatCompact(999_960), "1.00M");
  assert.equal(formatCompact(1_843_000), "1.84M");
  assert.equal(formatRate(0.0423), "4.2%");
  assert.deepEqual(percentChange(0.094), { direction: "up", text: "+9.4%", words: "up 9.4%" });
  assert.deepEqual(percentChange(-0.012), { direction: "down", text: "\u22121.2%", words: "down 1.2%" });
  assert.equal(percentChange(0.0004).direction, "flat");
  assert.equal(percentChange(0.0004).text, "0.0%");
  assert.equal(percentChange(-0.0004).text, "0.0%", "no negative zero");
  assert.equal(pointChange(0.31).text, "+0.3 pts");
  assert.equal(pointChange(-0.26).words, "down 0.3 percentage points");
});

test("the y-axis starts at 0, uses round steps and clears the highest day", () => {
  for (const max of [1_967, 4_822, 19_155, 26_292, 29_620, 31_000]) {
    const scale = niceScale(max);
    assert.equal(scale.ticks[0], 0);
    assert.equal(scale.ticks.at(-1), scale.max);
    assert.ok(scale.ticks.length >= 2 && scale.ticks.length <= 5, `${max}: ${scale.ticks}`);
    assert.ok(scale.max >= max * 1.05, `${max} has air above it`);
  }
  assert.deepEqual(niceScale(29_620).ticks, [0, 10_000, 20_000, 30_000, 40_000]);
  assert.equal(formatTick(20_000, 40_000), "20K");
  assert.equal(formatTick(2_000, 6_000), "2,000");
  assert.equal(formatTick(0, 6_000), "0");
});

test("the line is a smooth curve that never overshoots a day", () => {
  const points = [3, 9, 4, 4, 12, 2, 7].map((y, index) => ({ x: index * 10, y: y * 10 }));
  const d = linePath(points);
  assert.match(d, /^M0,30/);
  const segments = d.slice(1).split("C").slice(1);
  assert.equal(segments.length, points.length - 1);
  segments.forEach((segment, index) => {
    const numbers = segment.split(/[ ,]/).map(Number);
    const [c1y, c2y, endY] = [numbers[1], numbers[3], numbers[5]];
    const low = Math.min(points[index].y, points[index + 1].y);
    const high = Math.max(points[index].y, points[index + 1].y);
    assert.equal(endY, points[index + 1].y);
    for (const y of [c1y, c2y]) assert.ok(y >= low - 0.05 && y <= high + 0.05, `segment ${index}: ${y}`);
  });
  assert.match(areaPath(points, 200), /L60,200L0,200Z$/);
  assert.equal(linePath([]), "");
});

test("date labels thin out on narrow charts and always include the last day", () => {
  assert.deepEqual(dateTickIndexes(7, 480), [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(dateTickIndexes(7, 220), [0, 2, 4, 6]);
  assert.deepEqual(dateTickIndexes(30, 480), [1, 8, 15, 22, 29]);
  const narrow = dateTickIndexes(90, 230);
  assert.equal(narrow.at(-1), 89);
  assert.ok(narrow.length <= 5);
  for (let i = 1; i < narrow.length; i += 1) assert.ok(((narrow[i] - narrow[i - 1]) * 230) / 89 >= 64);
});

test("the chart is laid out in pixels and hover snaps to the nearest day", () => {
  const values = seriesFor("all", 30).map((day) => day.value);
  const geo = layoutChart(values, 520, 220);
  assert.equal(geo.points.length, 30);
  assert.equal(geo.points[0].x, geo.left);
  assert.equal(geo.points.at(-1)?.x, geo.right);
  assert.ok(geo.points.every((point) => point.y >= geo.top && point.y <= geo.bottom));
  assert.ok(
    geo.ticks.every((tick) => tick.y % 1 === 0.5),
    "grid lines sit on half pixels",
  );
  assert.equal(geo.dates.at(-1)?.anchor, "end");
  assert.equal(nearestIndex(-50, geo), 0);
  assert.equal(nearestIndex(10_000, geo), 29);
  assert.equal(nearestIndex(geo.points[12].x + 3, geo), 12);
});
