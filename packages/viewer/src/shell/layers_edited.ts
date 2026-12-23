/** The rows of the Layers tree that mark an edit of props. */

import type { ComponentEdits } from "./component_edits.js";
import type { ControlTarget } from "./control_values.js";
import { ENTRY_EDIT } from "./edit_overrides.js";

/** What the reader edited, whose rows the tree marks. */
export interface EditedLayers {
  /** Whether the shown entry's own props hold an edit. */
  entry: boolean;
  /** The keys of the components whose props hold an edit. */
  instances: ReadonlySet<string>;
  /** The row of a variant set that the edits belong to; none for a screen. */
  row: string | undefined;
}

/** What the edits of the shown entry, or of a set's shown row, mark. */
export function editedLayers(
  targets: ComponentEdits["targets"],
  shown: Pick<ControlTarget, "kind" | "path"> | undefined,
): EditedLayers {
  const keys = [...targets].flatMap(([key, { edited }]) =>
    edited.size ? [key] : [],
  );
  return {
    entry: keys.includes(ENTRY_EDIT),
    instances: new Set(keys.filter((key) => key !== ENTRY_EDIT)),
    row: shown?.kind === "component" ? shown.path : undefined,
  };
}
