"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from "react";
import {
  PERIODS,
  SCOPES,
  accountsIn,
  chartHeight,
  formatCompact,
  formatCount,
  formatRate,
  layoutChart,
  nearestIndex,
  percentChange,
  pointChange,
  seriesFor,
  summaryFor,
  type Change,
  type Period,
  type Scope,
} from "./growth-data";
import { useInView, useReducedMotion } from "./hooks";
import { PLATFORMS, PlatformIcon } from "./platforms";
import styles from "./growth.module.css";

/*
 * "Measure": the analytics stop of the interactive demo. Three headline numbers and one
 * chart of views per day, for all platforms or one, over 7, 30 or 90 days. The numbers count up
 * and the line draws in when they scroll into view; switching the selection redraws them.
 */

type Vars = CSSProperties & Record<`--${string}`, string | number>;
type Selection = { scope: Scope; period: Period };

/** Width the chart is laid out at before the browser measures it. */
const DEFAULT_WIDTH = 520;
const COUNT_MS = 900;
/** Tooltip box, kept in step with .tip in the CSS. */
const TIP_WIDTH = 158;
const TIP_HEIGHT = 74;

function scopeName(scope: Scope): string {
  return scope === "all" ? "All platforms" : PLATFORMS[scope].name;
}

/**
 * A number that counts from where it is to `target` (ease-out, ~900ms) once `play` is true.
 * State is only set from animation frames, never in the effect body.
 */
function useCountUp(target: number, play: boolean, reduced: boolean, firstDelay = 0): number {
  const [value, setValue] = useState(0);
  const shown = useRef(0);
  const first = useRef(true);
  useEffect(() => {
    if (!play || reduced) return;
    const from = shown.current;
    if (from === target) return;
    const wait = first.current ? firstDelay : 0;
    first.current = false;
    let frame = 0;
    let start = -1;
    const tick = (now: number) => {
      if (start < 0) start = now + wait;
      const progress = Math.min(1, Math.max(0, (now - start) / COUNT_MS));
      const eased = 1 - (1 - progress) ** 3;
      const next = progress === 1 ? target : from + (target - from) * eased;
      shown.current = next;
      setValue(next);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, play, reduced, firstDelay]);
  return reduced ? target : value;
}

/* ------------------------------------------------------------------------------------------ */
/* Small icons, all decorative.                                                                */

function Arrow({ direction }: { direction: Change["direction"] }) {
  return (
    <svg className={styles.arrow} viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false">
      {direction === "flat" ? (
        <path d="M2 6h7.5M6.5 3 9.5 6l-3 3" />
      ) : (
        <path d="M6 10V2.5M3 5.2 6 2.2l3 3" transform={direction === "down" ? "rotate(180 6 6)" : undefined} />
      )}
    </svg>
  );
}

function MetricIcon({ kind }: { kind: "followers" | "views" | "engagement" }) {
  return (
    <svg className={styles.metricIcon} viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
      {kind === "followers" && (
        <>
          <circle cx="6" cy="5.5" r="2.4" />
          <path d="M1.8 13c.4-2.3 2.1-3.6 4.2-3.6s3.8 1.3 4.2 3.6" />
          <path d="M10.6 3.4a2.2 2.2 0 0 1 0 4.2M12 9.6c1.2.5 2 1.6 2.2 3.2" />
        </>
      )}
      {kind === "views" && (
        <>
          <path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8s-2.4 4.5-6.5 4.5S1.5 8 1.5 8Z" />
          <circle cx="8" cy="8" r="2" />
        </>
      )}
      {kind === "engagement" && (
        <path d="M8 13.2S2.2 9.9 2.2 6.1A2.9 2.9 0 0 1 8 5a2.9 2.9 0 0 1 5.8 1.1c0 3.8-5.8 7.1-5.8 7.1Z" />
      )}
    </svg>
  );
}

function Chevron() {
  return (
    <svg className={styles.chevron} viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false">
      <path d="M3 4.5 6 7.5l3-3" />
    </svg>
  );
}

/** A change with its arrow and sign; colour only ever comes with both. */
function Delta({ change }: { change: Change }) {
  return (
    <span className={styles.change} data-direction={change.direction}>
      <Arrow direction={change.direction} />
      {change.text}
    </span>
  );
}

/* ------------------------------------------------------------------------------------------ */
/* Controls.                                                                                   */

function Controls({
  scope,
  period,
  onChoose,
}: {
  scope: Scope;
  period: Period;
  onChoose: (next: Selection) => void;
}) {
  return (
    <div className={styles.controls}>
      <div className={styles.platforms} role="group" aria-label="Platform">
        {SCOPES.map((option) => (
          <button
            key={option}
            type="button"
            className={styles.chip}
            aria-pressed={option === scope}
            onClick={() => onChoose({ scope: option, period })}
          >
            {option !== "all" && <PlatformIcon platform={option} size={16} />}
            <span>{option === "all" ? "All" : PLATFORMS[option].name}</span>
          </button>
        ))}
      </div>
      <div
        className={styles.periods}
        role="group"
        aria-label="Period"
        style={{ "--index": PERIODS.indexOf(period) } as Vars}
      >
        <span className={styles.periodThumb} aria-hidden="true" />
        {PERIODS.map((option) => (
          <button
            key={option}
            type="button"
            className={styles.period}
            aria-pressed={option === period}
            onClick={() => onChoose({ scope, period: option })}
          >
            {option} days
          </button>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------ */
/* The three headline numbers.                                                                 */

function MetricCards({ scope, period, reduced }: { scope: Scope; period: Period; reduced: boolean }) {
  const [ref, inView] = useInView<HTMLDListElement>({ threshold: 0.6 });
  const summary = summaryFor(scope, period);
  const followers = useCountUp(summary.followers, inView, reduced, 0);
  const views = useCountUp(summary.views, inView, reduced, 90);
  const rate = useCountUp(summary.rate, inView, reduced, 180);

  const cards: {
    key: "followers" | "views" | "engagement";
    label: string;
    shown: string;
    final: string;
    change: Change;
    versus: string;
  }[] = [
    {
      key: "followers",
      label: "Followers",
      shown: formatCompact(followers),
      final: formatCompact(summary.followers),
      change: percentChange(summary.followersChange),
      versus: `vs ${period} days ago`,
    },
    {
      key: "views",
      label: "Views",
      shown: formatCompact(views),
      final: formatCompact(summary.views),
      change: percentChange(summary.viewsChange),
      versus: `vs previous ${period} days`,
    },
    {
      key: "engagement",
      label: "Engagement rate",
      shown: formatRate(rate),
      final: formatRate(summary.rate),
      change: pointChange(summary.rateChange),
      versus: `vs previous ${period} days`,
    },
  ];

  return (
    <dl ref={ref} className={styles.cards}>
      {cards.map((card) => (
        <div key={card.key} className={styles.card}>
          <dt className={styles.cardLabel}>
            <MetricIcon kind={card.key} />
            {card.label}
          </dt>
          <dd className={styles.value}>
            <span aria-hidden="true">{card.shown}</span>
            <span className={styles.srOnly}>{card.final}</span>
          </dd>
          {/* Keyed on the text so a new comparison fades in. */}
          <dd key={`${card.change.text} ${card.versus}`} className={styles.delta}>
            <Delta change={card.change} />
            <span className={styles.versus}>{card.versus}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/* ------------------------------------------------------------------------------------------ */
/* The chart.                                                                                  */

function ViewsChart({
  scope,
  period,
  ghost,
  onGhostEnd,
  panelRef,
  inView,
  reduced,
}: {
  scope: Scope;
  period: Period;
  /** The selection being replaced, fading out while the new line draws. */
  ghost: Selection | null;
  onGhostEnd: () => void;
  panelRef: RefObject<HTMLDivElement | null>;
  inView: boolean;
  reduced: boolean;
}) {
  const plotRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  const [active, setActive] = useState<number | null>(null);
  const [viaKeys, setViaKeys] = useState(false);
  const [open, setOpen] = useState(false);
  const fillId = useId();
  const hintId = useId();
  const tableId = useId();

  // Lay the chart out in real pixels, so strokes and text stay crisp at every width.
  useEffect(() => {
    const element = plotRef.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (box && box.width > 0) setWidth(Math.round(box.width));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const series = seriesFor(scope, period);
  const height = chartHeight(width);
  const geo = layoutChart(
    series.map((day) => day.value),
    width,
    height,
  );
  const ghostGeo = ghost
    ? layoutChart(
        seriesFor(ghost.scope, ghost.period).map((day) => day.value),
        width,
        height,
      )
    : null;

  const count = series.length;
  const first = series[0];
  const last = series[count - 1];
  const end = geo.points[count - 1];
  const peak = series.reduce((best, day) => (day.value > best.value ? day : best), first);
  const range = `${first.label} – ${last.label}`;
  const summary = `Views per day, ${scopeName(scope).toLowerCase()}, ${first.label} to ${last.label}: from ${formatCompact(
    first.value,
  )} to ${formatCompact(last.value)}, highest ${formatCompact(peak.value)} on ${peak.label}.`;
  const accounts = accountsIn(scope);
  const state = reduced ? "static" : inView ? "drawn" : "waiting";

  const activeIndex = active === null ? null : Math.min(active, count - 1);
  const day = activeIndex === null ? null : series[activeIndex];
  const point = activeIndex === null ? null : geo.points[activeIndex];
  const dayChange = day ? percentChange(day.value / day.previous - 1) : null;

  // The tooltip sits beside the crosshair on the side with more room, and away from the line.
  let tip: { x: number; y: number } | null = null;
  if (point) {
    const plotMiddle = (geo.left + geo.right) / 2;
    const beside = point.x < plotMiddle ? point.x + 14 : point.x - 14 - TIP_WIDTH;
    const x = Math.min(Math.max(beside, 2), geo.width - TIP_WIDTH - 2);
    let y = point.y < (geo.top + geo.bottom) / 2 ? geo.bottom - TIP_HEIGHT - 6 : geo.top;
    const coversX = x < point.x + 10 && x + TIP_WIDTH > point.x - 10;
    const coversY = y < point.y + 10 && y + TIP_HEIGHT > point.y - 10;
    // Too narrow to sit beside the day: float just above it (over the chart's heading if need
    // be), or just below it when it is near the top.
    if (coversX && coversY) y = point.y - TIP_HEIGHT - 12 >= -44 ? point.y - TIP_HEIGHT - 12 : point.y + 12;
    tip = { x, y };
  }

  function indexAt(event: PointerEvent<HTMLDivElement>): number {
    const box = event.currentTarget.getBoundingClientRect();
    return nearestIndex(event.clientX - box.left, geo);
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    // Touch and pen: keep following the finger while it drags across the plot.
    if (event.pointerType !== "mouse") event.currentTarget.setPointerCapture(event.pointerId);
    setActive(indexAt(event));
    setViaKeys(false);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse" && event.buttons === 0) return;
    setActive(indexAt(event));
    setViaKeys(false);
  }

  function onPointerLeave(event: PointerEvent<HTMLDivElement>) {
    // A tap leaves the marker where it was; a mouse takes it away.
    if (event.pointerType === "mouse") setActive(null);
  }

  function onPointerCancel() {
    // The browser took the gesture over to scroll the page.
    setActive(null);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const current = activeIndex ?? count - 1;
    let next: number;
    switch (event.key) {
      case "ArrowLeft":
        next = activeIndex === null ? count - 1 : Math.max(0, current - 1);
        break;
      case "ArrowRight":
        next = activeIndex === null ? count - 1 : Math.min(count - 1, current + 1);
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = count - 1;
        break;
      case "Escape":
        setActive(null);
        return;
      default:
        return;
    }
    event.preventDefault();
    setActive(next);
    setViaKeys(true);
  }

  function onFocus(event: FocusEvent<HTMLDivElement>) {
    let keyboard = false;
    try {
      keyboard = event.currentTarget.matches(":focus-visible");
    } catch {
      keyboard = false;
    }
    if (!keyboard) return;
    setActive((current) => current ?? count - 1);
    setViaKeys(true);
  }

  function onBlur() {
    setActive(null);
    setViaKeys(false);
  }

  return (
    <div ref={panelRef} className={styles.chart}>
      <div className={styles.chartHead}>
        <div>
          <p className={styles.chartTitle}>Views per day</p>
          <p className={styles.chartScope}>
            {scopeName(scope)} · {accounts} {accounts === 1 ? "account" : "accounts"}
          </p>
        </div>
        <p className={styles.range}>{range}</p>
      </div>

      <div
        ref={plotRef}
        className={styles.plot}
        data-state={state}
        tabIndex={0}
        role="group"
        aria-label={summary}
        aria-describedby={hintId}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        onPointerCancel={onPointerCancel}
        onKeyDown={onKeyDown}
        onFocus={onFocus}
        onBlur={onBlur}
      >
        <svg
          className={styles.svg}
          width={geo.width}
          height={geo.height}
          viewBox={`0 0 ${geo.width} ${geo.height}`}
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" className={styles.fillTop} />
              <stop offset="1" className={styles.fillBottom} />
            </linearGradient>
          </defs>

          {/* Keyed on the scale, so new tick labels fade in. */}
          <g key={geo.ticks.map((tick) => tick.label).join(" ")} className={styles.grid}>
            {geo.ticks.map((tick) => (
              <g key={tick.value}>
                <line
                  className={tick.value === 0 ? styles.baseline : undefined}
                  x1={geo.left}
                  x2={geo.right}
                  y1={tick.y}
                  y2={tick.y}
                />
                <text className={styles.tick} x={geo.left - 8} y={tick.y + 3.5} textAnchor="end">
                  {tick.label}
                </text>
              </g>
            ))}
          </g>

          {ghost && ghostGeo && (
            <g
              key={`ghost ${ghost.scope} ${ghost.period}`}
              className={styles.ghost}
              onAnimationEnd={(event) => {
                if (event.target === event.currentTarget) onGhostEnd();
              }}
            >
              <path className={styles.ghostArea} d={ghostGeo.area} fill={`url(#${fillId})`} />
              <path className={styles.ghostLine} d={ghostGeo.line} />
            </g>
          )}

          {/* Keyed on the selection, so every change draws the line in again. */}
          <g key={`${scope} ${period}`}>
            <path className={styles.area} d={geo.area} fill={`url(#${fillId})`} />
            <path className={styles.line} d={geo.line} pathLength={1} />
            <circle className={styles.endHalo} cx={end.x} cy={end.y} r={4} />
            <circle className={styles.endDot} cx={end.x} cy={end.y} r={4} />
          </g>

          <g key={`dates ${period}`} className={styles.dates}>
            {geo.dates.map((date) => (
              <text
                key={date.index}
                className={styles.tick}
                x={date.x}
                y={geo.height - 9}
                textAnchor={date.anchor}
              >
                {series[date.index].label}
              </text>
            ))}
          </g>

          {point && (
            <g className={styles.hover}>
              <line
                className={styles.crosshair}
                x1={0}
                x2={0}
                y1={geo.top}
                y2={geo.bottom}
                style={{ transform: `translateX(${point.x}px)` }}
              />
              <circle className={styles.marker} cx={0} cy={0} r={5} style={{ transform: `translate(${point.x}px, ${point.y}px)` }} />
            </g>
          )}
        </svg>

        {day && dayChange && tip && (
          <div
            className={styles.tip}
            style={{ transform: `translate3d(${tip.x}px, ${tip.y}px, 0)` }}
            aria-hidden="true"
          >
            <p className={styles.tipDate}>{day.label}</p>
            <p className={styles.tipValue}>
              {formatCount(day.value)} <span>views</span>
            </p>
            <p className={styles.tipChange}>
              <Delta change={dayChange} />
              <span className={styles.versus}>vs {day.previousLabel}</span>
            </p>
          </div>
        )}
      </div>

      <p id={hintId} className={styles.srOnly}>
        Use the left and right arrow keys to read each day, and Home and End for the first and last day.
      </p>
      <p className={styles.srOnly} aria-live="polite">
        {viaKeys && day && dayChange
          ? `${day.label}: ${formatCount(day.value)} views, ${dayChange.words} on ${day.previousLabel}.`
          : ""}
      </p>

      <button
        type="button"
        className={styles.tableToggle}
        aria-expanded={open}
        aria-controls={tableId}
        onClick={() => setOpen((current) => !current)}
      >
        <Chevron />
        Show numbers
      </button>
      <div
        id={tableId}
        className={styles.tableWrap}
        hidden={!open}
        role="region"
        aria-label="Views per day as a table"
        tabIndex={0}
      >
        <table className={styles.table}>
          <caption className={styles.srOnly}>
            Views per day, {scopeName(scope).toLowerCase()}, {range}, with the change against the same day of the
            previous {period} days
          </caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Views</th>
              <th scope="col">Change</th>
            </tr>
          </thead>
          <tbody>
            {series.map((row, index) => (
              <tr key={row.daysAgo} data-active={index === activeIndex ? "" : undefined}>
                <th scope="row">{row.label}</th>
                <td>{formatCount(row.value)}</td>
                <td>
                  <Delta change={percentChange(row.value / row.previous - 1)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------ */

export function GrowthDemo() {
  const reduced = useReducedMotion();
  const [chartRef, chartInView] = useInView<HTMLDivElement>({ threshold: 0.45 });
  const [selection, setSelection] = useState<Selection>({ scope: "all", period: 30 });
  const [ghost, setGhost] = useState<Selection | null>(null);
  const { scope, period } = selection;
  const summary = summaryFor(scope, period);

  function choose(next: Selection) {
    if (next.scope === scope && next.period === period) return;
    setGhost(chartInView && !reduced ? selection : null);
    setSelection(next);
  }

  const announcement = `${scopeName(scope)}, last ${period} days: ${formatCompact(
    summary.followers,
  )} followers, ${formatCompact(summary.views)} views, ${formatRate(summary.rate)} engagement rate.`;

  return (
    <div className={styles.demo}>
      <Controls scope={scope} period={period} onChoose={choose} />
      <MetricCards scope={scope} period={period} reduced={reduced} />
      <ViewsChart
        scope={scope}
        period={period}
        ghost={ghost}
        onGhostEnd={() => setGhost(null)}
        panelRef={chartRef}
        inView={chartInView}
        reduced={reduced}
      />
      <p className={styles.srOnly} aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}
