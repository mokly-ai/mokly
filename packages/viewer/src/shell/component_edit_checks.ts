/**
 * Which edits a render request can hold after a publication. Serve rejects a
 * whole request when one edit does not fit its component, so a request holds
 * only the edits that passed a check against the installed schemas.
 */

import type { ComponentSchemaState } from "./component_details.js";
import {
  revalidated,
  withoutPreviews,
  withoutTarget,
  type ComponentEdits,
} from "./component_edits.js";
import {
  instanceTarget,
  type ComponentSchemas,
} from "./component_instance_target.js";
import type { ControlTarget } from "./control_values.js";
import {
  ENTRY_EDIT,
  wantedOverrides,
  type EditOverrides,
} from "./edit_overrides.js";

/**
 * How the edit of an instance stands: `checked` against the installed schema
 * of its component, `outdated` by a new schema, `waiting` for one that loads,
 * `failed` with its load, or `gone` with its component.
 */
type EditStanding = "checked" | "failed" | "gone" | "outdated" | "waiting";

/** How each instance edit stands, by instance key. */
function editStandings(
  { targets }: ComponentEdits,
  schemas: ComponentSchemas,
): ReadonlyMap<string, EditStanding> {
  const standings = new Map<string, EditStanding>();
  for (const [key, { detailId, path }] of targets)
    if (key !== ENTRY_EDIT)
      standings.set(key, standing(schemas(path), detailId));
  return standings;
}

function standing(
  state: ComponentSchemaState,
  detailId: string | undefined,
): EditStanding {
  if (!state || state.status === "loading") return "waiting";
  if (state.status !== "ready") return state.status;
  return state.detailId === detailId ? "checked" : "outdated";
}

/** The overrides of the checked edits, which a render can take now. */
export function checkedOverrides(
  edits: ComponentEdits,
  schemas: ComponentSchemas,
): EditOverrides {
  const standings = editStandings(edits, schemas);
  return wantedOverrides(
    new Map(
      [...edits.targets].filter(
        ([key]) => key === ENTRY_EDIT || standings.get(key) === "checked",
      ),
    ),
  );
}

/**
 * The edits while no render can take one of them. The previews stay while each
 * prop that they show is still edited and waits for its schema. Otherwise each
 * frame shows its saved view, such as after an Undo or a Reset.
 */
export function withoutRender(
  edits: ComponentEdits,
  schemas: ComponentSchemas,
): ComponentEdits {
  const standings = editStandings(edits, schemas);
  const waits = (key: string) => standings.get(key) === "waiting";
  const current = [...edits.rendered].every(([key, { overrides }]) => {
    const draft = edits.targets.get(key)?.draft ?? {};
    return (
      waits(key) &&
      Object.keys(overrides).every((name) => Object.hasOwn(draft, name))
    );
  });
  const shown = current ? edits : withoutPreviews(edits);
  return [...standings.keys()].some(waits)
    ? { ...shown, notice: "pending" }
    : shown;
}

/**
 * Names the edits that changed schemas ask to check and render again: an
 * outdated edit, one whose component is gone, and one whose load failed. It is
 * empty while no edit asks, and a check leaves only the failed ones in it.
 */
export function dueChecks(
  edits: ComponentEdits,
  schemas: ComponentSchemas,
): string {
  const due = [...editStandings(edits, schemas)].filter(
    ([, standing]) => standing !== "checked" && standing !== "waiting",
  );
  return due.length ? JSON.stringify(due) : "";
}

/** The edits without those of a component that the catalogue no longer lists. */
function withoutGone(
  edits: ComponentEdits,
  schemas: ComponentSchemas,
): ComponentEdits {
  let listed = edits;
  for (const [key, standing] of editStandings(edits, schemas))
    if (standing === "gone") listed = withoutTarget(listed, key);
  return listed;
}

/**
 * The edits while the page has no file. Without an edit of a component that is
 * gone, no notice stays, and the previews go only when they show such an edit.
 */
export function waitingEdits(
  edits: ComponentEdits,
  schemas: ComponentSchemas,
): ComponentEdits {
  const listed = withoutGone(edits, schemas);
  if (listed === edits) return edits;
  const current = [...edits.rendered.keys()].every((key) =>
    listed.targets.has(key),
  );
  return {
    ...(current ? listed : withoutPreviews(listed)),
    notice: undefined,
  };
}

/**
 * Check every edit whose schema is installed. An edit of a component that the
 * catalogue no longer lists goes. An edit whose schema loads, or failed to
 * load, stays as it is.
 */
export function checkedEdits(
  edits: ComponentEdits,
  entry: ControlTarget | undefined,
  schemas: ComponentSchemas,
): ComponentEdits {
  let checked = withoutGone(edits, schemas);
  for (const [key, { path }] of checked.targets) {
    if (key === ENTRY_EDIT) {
      if (entry) checked = revalidated(checked, key, entry);
      continue;
    }
    const state = schemas(path);
    if (state?.status === "ready")
      checked = revalidated(
        checked,
        key,
        instanceTarget(checked, key, path, state),
      );
  }
  return { ...checked, notice: undefined };
}
