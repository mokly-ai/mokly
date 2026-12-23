import { useMemo } from "react";

import type {
  StageFrame,
  StageFrameGeometry,
} from "./canvas_stage_geometry.js";

/** The stage's frame positions stay the same when only their content renders. */
export function useStageFrameGeometry(
  frames: readonly StageFrame[],
): readonly StageFrameGeometry[] {
  const geometry = frames.map(
    ({ column, current, frame, height, hidden, row, title, width }) => ({
      column,
      ...(current ? { current } : {}),
      frame,
      height,
      hidden,
      row,
      ...(title === undefined ? {} : { title }),
      width,
    }),
  );
  const key = JSON.stringify(geometry);
  return useMemo(() => geometry, [key]);
}
