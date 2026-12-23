import type { InstanceEdit } from "../generated/sidecar/InstanceEdit.js";

import type { RenderSession } from "./runtime.js";

/** The edit that this render applies to an instance, if any. */
export function instanceEdit(
  session: RenderSession,
  key: string,
  componentPath: string,
): InstanceEdit | undefined {
  const edits = session.instanceEdits;
  if (!edits || !Object.hasOwn(edits, key)) return undefined;
  const edit = edits[key];
  return edit?.componentPath === componentPath ? edit : undefined;
}

/** The values of an edit, which a render never shares with another render. */
export function editedValues(edit: InstanceEdit): Record<string, unknown> {
  return structuredClone(edit.set);
}
