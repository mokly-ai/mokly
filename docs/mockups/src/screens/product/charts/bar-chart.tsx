import { ChartFrame, axisDays } from "./chart-frame";
import { formatCount, niceRange, percentOf } from "./format";

/** One day's value of a daily series. */
export interface DayValue {
  day: string;
  value: number;
}

/**
 * A count per day as thin columns on one baseline: one column per day in the
 * single accent hue, 2px of surface between neighbours, and a rounded top. A
 * day with nothing draws no column. The newest column is the darker accent,
 * so the day the card's figure names stands out.
 */
export function BarChart({
  days,
  summary,
  waiting = false,
}: {
  days: readonly DayValue[];
  /** What the chart shows, for a reader who cannot see it. */
  summary: string;
  waiting?: boolean;
}) {
  const max = Math.max(0, ...days.map((day) => day.value));
  const axis = niceRange(0, max, true);
  return (
    <ChartFrame
      axis={axis}
      days={axisDays(days.map((day) => day.day))}
      summary={summary}
      waiting={waiting}
    >
      <div className="fo-chart-columns">
        {days.map((day, index) => (
          <span
            key={day.day}
            className={
              "fo-chart-column" +
              (index === days.length - 1 ? " fo-chart-column-current" : "")
            }
            style={{
              height: percentOf(day.value, axis.floor, axis.ceiling) + "%",
            }}
            title={day.day + ": " + formatCount(day.value)}
          />
        ))}
      </div>
    </ChartFrame>
  );
}
