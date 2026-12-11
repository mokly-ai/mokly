import type { ReactNode } from "react";

import { TextBar } from "../placeholders";

import { formatCount, percentOf } from "./format";

/** A value axis: its bottom, its top and the step between its gridlines. */
export interface ChartAxis {
  floor: number;
  ceiling: number;
  step: number;
}

/** The values of an axis's gridlines, from the bottom up. */
function gridValues({ floor, ceiling, step }: ChartAxis): number[] {
  const values: number[] = [];
  for (let value = floor; value <= ceiling; value += step) values.push(value);
  return values;
}

/**
 * The frame a time chart draws its marks in: round value labels at the left,
 * a solid hairline at each, the plot, and the first, middle and last day
 * beneath it. The frame is one image to assistive technology, named by
 * `summary`, so its labels and marks are hidden from it. While the read runs,
 * the gridlines stay and each label is a bar, and the plot holds no mark.
 */
export function ChartFrame({
  axis,
  days,
  summary,
  waiting = false,
  children,
}: {
  axis: ChartAxis;
  /** The first, middle and last day of the plot. */
  days: readonly [string, string, string];
  summary: string;
  waiting?: boolean;
  /** The marks, laid over the plot. */
  children?: ReactNode;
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
            style={{
              bottom: percentOf(value, axis.floor, axis.ceiling) + "%",
            }}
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
            style={{
              bottom: percentOf(value, axis.floor, axis.ceiling) + "%",
            }}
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

/** The first, middle and last of a series's day labels. */
export function axisDays(
  labels: readonly string[],
): readonly [string, string, string] {
  return [
    labels[0] ?? "",
    labels[Math.floor((labels.length - 1) / 2)] ?? "",
    labels[labels.length - 1] ?? "",
  ];
}
