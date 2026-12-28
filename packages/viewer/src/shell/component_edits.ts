/**
 * The temporary prop edits of one workspace, outside React: the edits of the
 * shown entry and of the components inside it, which render together. An
 * edit belongs to a target: the entry, or one component instance by its key.
 */

import type { ComponentRenderSuccess } from "../components/render_types.js";

import {
  draftNotice,
  type ControlsNotice,
} from "./component_controls_state.js";
import {
  carriedDraft,
  fittingOverrides,
  keptOverrides,
  recheckedOverrides,
  sameRules,
} from "./component_schema_change.js";
import type { ControlDraftField } from "./control_fields.js";
import {
  changedFields,
  controlDraft,
  validateControlDraft,
  type ControlDraft,
  type ControlTarget,
} from "./control_values.js";
import {
  ENTRY_EDIT,
  type EditOverrides,
  type TargetOverrides,
} from "./edit_overrides.js";
import {
  capturedValues,
  keptValues,
  type ValuesBefore,
} from "./edited_values.js";

/** The reader's edit of one target. */
interface TargetEdit extends TargetOverrides {
  /** The rules that checked the edit, and the id of their detail file. */
  rules: Pick<ControlTarget, "controls" | "propSchema">;
  detailId: string | undefined;
  /** The fields that the reader changed, as entered. */
  draft: ControlDraft;
  /** The changed props whose value differs from the saved one, or is not valid. */
  edited: ReadonlySet<string>;
  errors: Readonly<Record<string, string>>;
  /** The overrides of the last render that held this edit. */
  kept: TargetOverrides["overrides"];
}

/** The edits of one scope: one shown entry, with or without a compare mode. */
export interface ComponentEdits {
  scope: string;
  deploymentId: string | undefined;
  targets: ReadonlyMap<string, TargetEdit>;
  saved: ValuesBefore;
  /** The overrides that the previews show. */
  rendered: EditOverrides;
  previews: ReadonlyMap<string, ComponentRenderSuccess>;
  /** What the render of all edits says. */
  notice: ControlsNotice | undefined;
  /** The target that the reader changed last. */
  last: string | undefined;
  /** The target that Reset restored, until the next change. */
  restored: string | undefined;
}

/** What the Props form shows of one target. */
export interface ComponentEditorState {
  draft: ControlDraft;
  edited: ReadonlySet<string>;
  errors: Readonly<Record<string, string>>;
  notice: ControlsNotice | undefined;
}

const NO_FIELDS: ReadonlySet<string> = new Set();

/** The start of a scope: every target shows its saved props. */
export function noEdits(scope: string, deploymentId?: string): ComponentEdits {
  return {
    scope,
    deploymentId,
    targets: new Map(),
    saved: new Map(),
    rendered: new Map(),
    previews: new Map(),
    notice: undefined,
    last: undefined,
    restored: undefined,
  };
}

/** Whether any target holds an edit. */
export function hasEdits(edits: ComponentEdits): boolean {
  return [...edits.targets.values()].some((edit) => edit.edited.size > 0);
}

/** What the form of `target` shows: its saved props under the reader's edit. */
export function editorState(
  edits: ComponentEdits,
  key: string,
  target: ControlTarget,
): ComponentEditorState {
  const edit = edits.targets.get(key);
  return {
    draft: { ...controlDraft(target), ...edit?.draft },
    edited: edit?.edited ?? NO_FIELDS,
    errors: edit?.errors ?? {},
    notice: targetNotice(edits, key),
  };
}

/**
 * The notice of one target: its own invalid value first, then what the
 * render of all edits says, on each edited target and on the last changed one.
 */
function targetNotice(
  edits: ComponentEdits,
  key: string,
): ControlsNotice | undefined {
  const edit = edits.targets.get(key);
  if (edit && Object.keys(edit.errors).length) return draftNotice(edit.errors);
  const { notice } = edits;
  if (edits.restored === key && (notice === undefined || notice === "pending"))
    return "restored";
  return edit?.edited.size || edits.last === key ? notice : undefined;
}

/** Enter one field of a target. */
export function withField(
  edits: ComponentEdits,
  key: string,
  target: ControlTarget,
  name: string,
  field: ControlDraftField,
): ComponentEdits {
  const draft = { ...heldDraft(edits, key, target), [name]: field };
  return withDraft(edits, key, target, draft);
}

/** Take the edit of one field back. */
export function withoutField(
  edits: ComponentEdits,
  key: string,
  target: ControlTarget,
  name: string,
): ComponentEdits {
  const draft = Object.fromEntries(
    Object.entries(heldDraft(edits, key, target)).filter(
      ([field]) => field !== name,
    ),
  );
  return withDraft(edits, key, target, draft);
}

/** The changed fields of a target, as its current controls show them. */
function heldDraft(
  edits: ComponentEdits,
  key: string,
  target: ControlTarget,
): ControlDraft {
  const edit = edits.targets.get(key);
  return edit ? carriedDraft(edit.draft, edit.rules.controls, target) : {};
}

/** Validate a target's edit again, such as after its component changed. */
export function revalidated(
  edits: ComponentEdits,
  key: string,
  target: ControlTarget,
): ComponentEdits {
  const edit = edits.targets.get(key);
  if (!edit) return edits;
  const { last, restored } = edits;
  const draft = heldDraft(edits, key, target);
  return {
    ...withDraft(edits, key, target, draft, edit),
    last,
    restored,
  };
}

/**
 * A target's edit with `draft` as its changed fields. A field that shows its
 * saved value again leaves the edit. With an invalid value the target keeps
 * the overrides that the previews show. A check of the `earlier` edit after a
 * publication keeps its overrides, or decides each prop under changed rules.
 */
function withDraft(
  edits: ComponentEdits,
  key: string,
  target: ControlTarget,
  draft: ControlDraft,
  earlier?: TargetEdit,
): ComponentEdits {
  const entered = Object.fromEntries(changedFields(target, draft));
  const scope = key === ENTRY_EDIT ? "complete" : "changed";
  const { edited, errors, overrides } = validateControlDraft(
    target,
    entered,
    scope,
  );
  const rendered = edits.rendered.get(key)?.overrides ?? {};
  const last = edits.targets.get(key)?.kept ?? rendered;
  const kept = keptOverrides(last, target, entered);
  const targets = new Map(edits.targets);
  if (Object.keys(entered).length)
    targets.set(key, {
      rules: { controls: target.controls, propSchema: target.propSchema },
      detailId: target.detailId,
      draft: entered,
      edited,
      errors,
      kept,
      overrides:
        overrides ??
        (!earlier
          ? fittingOverrides(edits.rendered.has(key) ? kept : {}, target)
          : sameRules(earlier.rules, target)
            ? earlier.overrides
            : recheckedOverrides(target, entered, kept, scope)),
      path: target.path,
    });
  else targets.delete(key);
  return {
    ...edits,
    targets,
    saved:
      key === ENTRY_EDIT
        ? edits.saved
        : capturedValues(edits.saved, key, target, Object.keys(entered)),
    notice: undefined,
    last: key,
    restored: undefined,
  };
}

/** Restore the saved props of one target; the edits of the others stay. */
export function withReset(edits: ComponentEdits, key: string): ComponentEdits {
  const { targets } = withoutTarget(edits, key);
  return { ...edits, targets, notice: undefined, last: key, restored: key };
}

/** Drop the edit of a target that the catalogue no longer has. */
export function withoutTarget(
  edits: ComponentEdits,
  key: string,
): ComponentEdits {
  const targets = new Map(edits.targets);
  targets.delete(key);
  return { ...edits, targets };
}

/** The edits after an accepted render of `rendered`. */
export function withAccepted(
  edits: ComponentEdits,
  rendered: EditOverrides,
  results: readonly (readonly [string, ComponentRenderSuccess])[],
): ComponentEdits {
  return {
    ...edits,
    notice: undefined,
    previews: new Map([...edits.previews, ...results]),
    rendered,
    saved: keptValues(edits, rendered),
    targets: new Map(
      [...edits.targets].map(([key, edit]) => [
        key,
        { ...edit, kept: rendered.get(key)?.overrides ?? edit.kept },
      ]),
    ),
  };
}

/** The edits while no preview shows them, so each frame shows its saved view. */
export function withoutPreviews(edits: ComponentEdits): ComponentEdits {
  const rendered: EditOverrides = new Map();
  return {
    ...edits,
    previews: new Map(),
    rendered,
    saved: keptValues(edits, rendered),
  };
}

export function onDeployment(
  edits: ComponentEdits,
  deploymentId: string | undefined,
): ComponentEdits {
  return edits.deploymentId === deploymentId
    ? edits
    : { ...withoutPreviews(edits), deploymentId, notice: undefined };
}
