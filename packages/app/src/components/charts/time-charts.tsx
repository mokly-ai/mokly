import type { ReactNode } from "react";

import { TextBar } from "../placeholders";

import { formatCount, linePath, niceRange, percentOf } from "./format";
import type { ChartAxis } from "./format";

/**
 * The time charts of the Folio dashboard, as the catalogue's `charts` draw
 * them: a count per day as columns and a running total as a line, in one
 * frame of round value labels, gridlines and the first, middle and last day.
 */

/** One day's value of a daily series, oldest first in a series. */
export interface DayValue {
  /** The day as the axis and the column's title say it, such as "14 Sep". */
  day: string;
  value: number;
}

/**
 * The axis a chart waits on: five gridlines, as most stored histories draw,
 * so the frame keeps its shape when the read answers.
 */
const waitingAxis: ChartAxis = { floor: 0, ceiling: 4, step: 1 };

/** The values of an axis's gridlines, from the bottom up. */
function gridValues({ floor, ceiling, step }: ChartAxis): number[] {
  const values: number[] = [];
  for (let value = floor; value <= ceiling; value += step) values.push(value);
  return values;
}

/** The first, middle and last of a series's day labels. */
function axisDays(labels: readonly string[]): readonly string[] {
  return [
    labels[0] ?? "",
    labels[Math.floor((labels.length - 1) / 2)] ?? "",
    labels[labels.length - 1] ?? "",
  ];
}

/**
 * The frame a time chart draws its marks in: round value labels at the left,
 * a solid hairline at each, the plot, and the first, middle and last day
 * beneath it. The frame is one image to assistive technology, named by
 * `summary`, so its labels and marks are hidden from it. While the read runs,
 * the gridlines stay, each label is a bar, and the plot holds no mark.
 */
function ChartFrame({
  axis,
  days,
  summary,
  waiting,
  children,
}: {
  axis: ChartAxis;
  days: readonly string[];
  summary: string;
  waiting: boolean;
  children: ReactNode;
}) {
  const grid = gridValues(axis);
  return (
    <div
      className="fo-chart"
      {...(waiting
        ? { "aria-hidden": true }
        : { role: "img", "aria-label": summary })}
    >
      <div className="fo-chart-y" aria-hidden="true">
        {grid.map((value) => (
          <span
            key={value}
            className="fo-chart-tick"
            style={{ bottom: percentOf(value, axis.floor, axis.ceiling) + "%" }}
          >
            {waiting ? <TextBar width="1.75em" /> : formatCount(value)}
          </span>
        ))}
      </div>
      <div className="fo-chart-plot" aria-hidden="true">
        {grid.map((value) => (
          <span
            key={value}
            className="fo-chart-gridline"
            style={{ bottom: percentOf(value, axis.floor, axis.ceiling) + "%" }}
          />
        ))}
        {!waiting && children}
      </div>
      <div className="fo-chart-x" aria-hidden="true">
        {days.map((day, index) => (
          <span key={index}>{waiting ? <TextBar width="3em" /> : day}</span>
        ))}
      </div>
    </div>
  );
}

/**
 * A count per day as thin columns on one baseline: one column per day in the
 * accent, 2px of surface between neighbours, and a rounded top. A day with
 * nothing draws no column. The newest column is the darker accent. Each
 * column's title gives its day and count to a pointer.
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
  const axis = waiting
    ? waitingAxis
    : niceRange(0, Math.max(0, ...days.map((day) => day.value)), true);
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
            key={day.day + index}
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

/**
 * A running total per day as one 2px line in the accent over a 10% wash, on
 * an axis that starts at a round value below the series, with the newest day
 * as a dot in a ring of the surface.
 */
export function LineChart({
  days,
  summary,
  waiting = false,
}: {
  days: readonly DayValue[];
  summary: string;
  waiting?: boolean;
}) {
  const values = days.map((day) => day.value);
  const axis =
    waiting || values.length === 0
      ? waitingAxis
      : niceRange(Math.min(...values), Math.max(...values), false);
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

/**
 * A metric tile's trend: one quiet line in the muted ink, scaled between its
 * own lowest and highest day, with the newest day as a dot in the accent. It
 * has no axis or label, and it is hidden from assistive technology.
 */
export function Sparkline({ values }: { values: readonly number[] }) {
  const low = Math.min(...values);
  const high = Math.max(...values);
  // A flat series sits mid-height rather than on the floor.
  const ys = values.map((value) =>
    high === low ? 50 : 92 - percentOf(value, low, high) * 0.84,
  );
  const last = ys[ys.length - 1] ?? 50;
  return (
    <span className="fo-sparkline" aria-hidden="true">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        <path
          className="fo-sparkline-stroke"
          d={linePath(ys)}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <span className="fo-sparkline-dot" style={{ top: last + "%" }} />
    </span>
  );
}
