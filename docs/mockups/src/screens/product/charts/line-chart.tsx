import type { DayValue } from "./bar-chart";
import { ChartFrame, axisDays } from "./chart-frame";
import { niceRange, percentOf } from "./format";
import { linePath } from "./paths";

/**
 * A running total per day as one 2px line in the accent hue over a 10% wash,
 * on an axis that starts at a round value below the series, with the newest
 * day marked by a dot in a ring of the surface.
 */
export function LineChart({
  days,
  summary,
  waiting = false,
}: {
  days: readonly DayValue[];
  /** What the chart shows, for a reader who cannot see it. */
  summary: string;
  waiting?: boolean;
}) {
  const values = days.map((day) => day.value);
  const axis = niceRange(Math.min(...values), Math.max(...values), false);
  const points = values.map(
    (value) => 100 - percentOf(value, axis.floor, axis.ceiling),
  );
  const last = points[points.length - 1] ?? 100;
  return (
    <ChartFrame
      axis={axis}
      days={axisDays(days.map((day) => day.day))}
      summary={summary}
      waiting={waiting}
    >
      <svg
        className="fo-chart-line"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
      >
        <path className="fo-chart-area" d={linePath(points) + " V100 H0 Z"} />
        <path
          className="fo-chart-stroke"
          d={linePath(points)}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <span className="fo-chart-dot" style={{ top: last + "%" }} />
    </ChartFrame>
  );
}
