import { useId } from "react";
import type { ReactNode } from "react";

import { ControlGroup } from "./control-group";

/**
 * One row of `Facts`: its label and its value. `"control"` marks a value that
 * holds a control, which the row then draws as a group named by its label.
 */
export type FactRow = readonly [
  label: string,
  value: ReactNode,
  holds?: "control" | undefined,
];

/** One read-only fact of `Facts`. */
export function Fact({ row: [label, value, holds] }: { row: FactRow }) {
  const labelId = useId();
  return (
    <div>
      <dt id={holds && labelId}>{label}</dt>
      <dd>
        {holds ? <ControlGroup wordsId={labelId}>{value}</ControlGroup> : value}
      </dd>
    </div>
  );
}
