import { cn } from "@/lib/utils";

const WIDTH = 120;
const HEIGHT = 32;
const PAD = 2;

/** Fills gaps with the last known value (or the first one, before any) so the line stays continuous. */
function bridge(values: readonly (number | null)[]): number[] | null {
  const first = values.find((v) => v !== null);
  if (first === undefined || first === null) return null;
  let last = first;
  return values.map((v) => (v === null ? last : (last = v)));
}

/**
 * A decorative trend line for a stat tile: the previous period in the muted
 * hue, the current period in the accent. The tile's numbers carry the
 * values, so it is hidden from assistive tech.
 */
export function Sparkline({
  previous,
  current,
  className,
}: {
  previous: readonly (number | null)[];
  current: readonly (number | null)[];
  className?: string;
}) {
  const values = bridge([...previous, ...current]);
  if (!values || values.length < 2) return null;

  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const step = WIDTH / (values.length - 1);
  const points = values.map((v, i) => {
    const x = i * step;
    const y = max === min ? HEIGHT / 2 : PAD + (1 - (v - min) / span) * (HEIGHT - PAD * 2);
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  });
  // The current segment starts at the last previous point so the two join up.
  const split = Math.max(previous.length - 1, 0);
  const before = points.slice(0, split + 1);
  const after = points.slice(split);

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="none"
      aria-hidden
      focusable="false"
      className={cn("h-8 w-full overflow-visible", className)}
    >
      {before.length > 1 ? (
        <polyline
          points={before.join(" ")}
          fill="none"
          stroke="var(--chart-muted)"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      ) : null}
      <polyline
        points={after.join(" ")}
        fill="none"
        stroke="var(--chart-1)"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
