/**
 * The temporary prop edits of one workspace, outside React: the edits of the
 * shown entry and of the components inside it, which render together. An
 * edit belongs to a target: the entry, or one component instance by its key.
 */

import type {
  ComponentWireProps,
  ComponentWireValue,
} from "../components/prop_types.js";
import type { ComponentRenderSuccess } from "../components/render_types.js";

import {
  draftNotice,
  type ControlsNotice,
} from "./component_controls_state.js";
import {
  changedFields,
  controlDraft,
  validateControlDraft,
  type ControlDraft,
  type ControlDraftField,
  type ControlTarget,
} from "./control_values.js";
import {
  ENTRY_EDIT,
  type EditOverrides,
  type TargetOverrides,
} from "./edit_overrides.js";

/** The reader's edit of one target. */
interface TargetEdit extends TargetOverrides {
  /** The fields that the reader changed, as entered. */
  draft: ControlDraft;
  /** The changed props whose value differs from the saved one, or is not valid. */
  edited: ReadonlySet<string>;
  errors: Readonly<Record<string, string>>;
}

/** The edits of one scope: one shown entry, with or without a compare mode. */
export interface ComponentEdits {
  scope: string;
  deploymentId: string | undefined;
  targets: ReadonlyMap<string, TargetEdit>;
  /**
   * The values that the shown view gave each instance's edited props before
   * the edit. The usage of a render reports the edited values instead.
   */
  saved: ReadonlyMap<
    string,
    ReadonlyMap<string, ComponentWireValue | undefined>
  >;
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

/**
 * The props of a target before its edit: `props`, which the shown view gives
 * it, with each edited prop at the value that it had.
 */
export function propsBefore(
  edits: ComponentEdits,
  key: string,
  props: ComponentWireProps,
): ComponentWireProps {
  const saved = edits.saved.get(key);
  if (!saved?.size) return props;
  const before = new Map<string, ComponentWireValue | undefined>([
    ...Object.entries(props),
    ...saved,
  ]);
  return Object.fromEntries(
    [...before].flatMap(([name, value]) =>
      value === undefined ? [] : [[name, value]],
    ),
  );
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
  const draft = { ...edits.targets.get(key)?.draft, [name]: field };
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
    Object.entries(edits.targets.get(key)?.draft ?? {}).filter(
      ([field]) => field !== name,
    ),
  );
  return withDraft(edits, key, target, draft);
}

/** Validate a target's edit again, such as after its component changed. */
export function revalidated(
  edits: ComponentEdits,
  key: string,
  target: ControlTarget,
): ComponentEdits {
  const draft = edits.targets.get(key)?.draft;
  if (!draft) return edits;
  const { last, restored } = edits;
  return { ...withDraft(edits, key, target, draft), last, restored };
}

/**
 * A target's edit with `draft` as its changed fields. A field that shows its
 * saved value again leaves the edit. With an invalid value the target keeps
 * the overrides that the previews show, its last valid props.
 */
function withDraft(
  edits: ComponentEdits,
  key: string,
  target: ControlTarget,
  draft: ControlDraft,
): ComponentEdits {
  const entered = Object.fromEntries(changedFields(target, draft));
  const { edited, errors, overrides } = validateControlDraft(
    target,
    entered,
    key === ENTRY_EDIT ? "complete" : "changed",
  );
  const targets = new Map(edits.targets);
  if (Object.keys(entered).length)
    targets.set(key, {
      draft: entered,
      edited,
      errors,
      overrides: overrides ?? edits.rendered.get(key)?.overrides ?? {},
      path: target.path,
    });
  else targets.delete(key);
  return {
    ...edits,
    targets,
    saved:
      key === ENTRY_EDIT
        ? edits.saved
        : captured(edits.saved, key, target, Object.keys(entered)),
    notice: undefined,
    last: key,
    restored: undefined,
  };
}

/** Keep the value of each newly edited prop of an instance. */
function captured(
  saved: ComponentEdits["saved"],
  key: string,
  target: ControlTarget,
  names: readonly string[],
): ComponentEdits["saved"] {
  const known = saved.get(key);
  const added = names.filter((name) => !known?.has(name));
  if (!added.length) return saved;
  const values = new Map(known);
  const props = new Map(Object.entries(target.props));
  for (const name of added) values.set(name, props.get(name));
  return new Map(saved).set(key, values);
}

/** Restore the saved props of one target; the edits of the others stay. */
export function withReset(edits: ComponentEdits, key: string): ComponentEdits {
  const targets = new Map(edits.targets);
  targets.delete(key);
  return { ...edits, targets, notice: undefined, last: key, restored: key };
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

/** The kept values that a shown or an entered edit still hides. */
function keptValues(
  { saved, targets }: ComponentEdits,
  rendered: EditOverrides,
): ComponentEdits["saved"] {
  return new Map(
    [...saved].flatMap(([key, values]) => {
      const kept = [...values].filter(
        ([name]) =>
          Object.hasOwn(targets.get(key)?.draft ?? {}, name) ||
          Object.hasOwn(rendered.get(key)?.overrides ?? {}, name),
      );
      return kept.length ? [[key, new Map(kept)] as const] : [];
    }),
  );
}
