/**
 * The input of Inspect's Layers tree for a test that renders Inspect without
 * a workspace: the one listed frame, no selection, and callbacks that do nothing.
 */

import type { CanvasFramePlan } from "../src/shell/canvas_frames.js";
import type { WorkspaceLayersInput } from "../src/shell/workspace_layers.js";

export function layersInput(
  frame: CanvasFramePlan | undefined,
  input: Partial<WorkspaceLayersInput> = {},
): WorkspaceLayersInput {
  return {
    frame,
    frames: frame ? [frame] : [],
    selected: undefined,
    separator: {},
    titles: new Map(),
    hover: () => undefined,
    select: () => undefined,
    ...input,
  };
}
