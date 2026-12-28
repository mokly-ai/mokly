/** Shared state and scope helpers for temporary prop editing. */

import type { ReactNode, RefObject } from "react";

import { decodeProps } from "../components/codec.js";
import {
  ComponentRenderError,
  type ComponentRenderSuccess,
} from "../components/render_types.js";
import type { GeneratedComponentView } from "../components/views.js";

import type { CanvasFramePlan } from "./canvas_frames.js";
import type { CanvasSelected } from "./canvas_selection.js";
import type { EditingStatus } from "./component_live_start.js";
import { WHOLE_PROPS_ERROR, type ControlTarget } from "./control_values.js";
import type { LiveEditingStart } from "./data_context.js";
import type { EditedLayers } from "./layers_edited.js";
import type { RetryFocus } from "./retry_focus.js";
import type { WorkspaceData } from "./workspace_data.js";

/** What the workspace gives the controls of its entry. */
export interface ComponentControlsInput {
  /**
   * A compare mode shows. Showing one, or leaving it, starts the edits again
   * from the saved props, because a comparison never shows temporary props.
   */
  comparing: boolean;
  contexts: readonly GeneratedComponentView[];
  data: WorkspaceData;
  /** The canvas's frames, on one of which the reader selects a component. */
  frames: readonly CanvasFramePlan[];
  /** The owner of the entry's state, whose page ids and renders a switch drops. */
  owner: string;
  /**
   * The path of the shown entry, or of a set's chosen row, which owns the
   * edits. It stays while the file of the entry loads again or fails to load.
   */
  path: string | undefined;
  /** The Try again of the Props tab, whose recovery ends on the heading. */
  recovery: RetryFocus;
  selected: CanvasSelected | undefined;
  /** What Props edits: none while no file of the entry gives its props. */
  target: ControlTarget | undefined;
  workspaceRef: RefObject<HTMLElement | null>;
}

/** Control output consumed by the stage, the Layers tree, and the Props panel. */
export interface ComponentControlsResult {
  /** The targets that hold an edit, which their Layers rows mark. */
  edited: EditedLayers;
  /** The selected component's form: none outside Serve or without controls. */
  instancePanel: ReactNode;
  panel: ReactNode;
  /** A render of the edits is in flight; the preview says so. */
  pending: boolean;
  /** The status region of an edit's render, outside the busy preview. */
  previewStatus: ReactNode;
  previewViews: readonly GeneratedComponentView[];
}

/** Start live editing again after its start failed, with focus on the notice. */
export function restartEditing(
  start: LiveEditingStart | undefined,
  focus: { request(name: "notice"): void },
): (() => void) | undefined {
  if (start?.status !== "failed") return undefined;
  return () => {
    focus.request("notice");
    start.retry();
  };
}

/**
 * What the panel says about the edits: the reset confirmation, a render in
 * flight, or why the preview shows other props than the fields.
 */
export type ControlsNotice =
  | "restored"
  | "pending"
  | "invalid"
  | "invalid-together"
  | "failed"
  | "expired";

/**
 * What the Props panel offers: fields to edit, fields that wait for or
 * failed to start editing in Serve, or the saved props without fields, also
 * with the host's reason while its live start is unavailable.
 */
export type ControlsMode =
  | "editable"
  | "preparing"
  | "preparing-failed"
  | "published"
  | "unavailable"
  | "removed"
  | "read-only"
  | "no-props";

/** The Props panel's mode for the shown entry in the current product context. */
export function controlsMode(
  target: ControlTarget,
  editing: EditingStatus | undefined,
): ControlsMode {
  if (target.removed) return "removed";
  if (!Object.keys(target.controls).length)
    return Object.keys(decodeProps(target.props)).length ||
      target.suppliedSlots.length
      ? "read-only"
      : "no-props";
  if (editing === "ready") return "editable";
  if (editing === "preparing") return "preparing";
  if (editing === "unavailable") return "unavailable";
  return editing === "failed" ? "preparing-failed" : "published";
}

/** A rejected draft names its fields, or says its values fail together. */
export function draftNotice(
  errors: Readonly<Record<string, string>>,
): ControlsNotice {
  return Object.hasOwn(errors, WHOLE_PROPS_ERROR)
    ? "invalid-together"
    : "invalid";
}

/**
 * A failed render keeps the edits and the last valid preview. The shell
 * checks each field and the props as a whole first, so Serve's 400 means
 * the values fail together. A 409 stays pending: the shell renders again
 * once it adopts the new revision.
 */
export function withRenderFailure<
  State extends { notice: ControlsNotice | undefined },
>(state: State, error: unknown): State {
  const code = error instanceof ComponentRenderError ? error.code : undefined;
  if (code === "stale-revision") return { ...state, notice: "pending" };
  return {
    ...state,
    notice: code === "invalid-input" ? "invalid-together" : "failed",
  };
}

/** Context identity for saved and temporary preview results. */
export function controlViewKey(
  view: Pick<GeneratedComponentView, "colorScheme" | "viewport">,
): string {
  return `${view.viewport}/${view.colorScheme}`;
}

/** The props that the shown frames of the edited entry show. */
export type ShownProps = "edited" | "saved";

/**
 * Whether the shown frames of the edited entry, the views that an edit
 * renders, show an edit that rendered or the saved props. A frame shows an
 * edit while the editor holds an accepted render of its view. The editor
 * holds none before the first accepted render, after Reset, after an expired
 * preview, and in a new scope. A frame that no accepted render covers, such
 * as one that the compact layout just picked, shows its saved view. When
 * only some shown frames hold an edit, such as after the Frames filter shows
 * another frame and its render fails, the edit counts: those frames show the
 * last valid props.
 */
export function shownProps(
  contexts: readonly GeneratedComponentView[],
  previews: ReadonlyMap<string, ComponentRenderSuccess>,
): ShownProps {
  return contexts.some((view) => previews.has(controlViewKey(view)))
    ? "edited"
    : "saved";
}

/**
 * Swap the shown entry's saved views for their accepted temporary previews.
 * Without previews the saved array itself returns, and one set of previews
 * gives one array per owner: the workspace keys its frame sessions and their
 * presentation on this array, so a new array on every render would claim the
 * inspection again on every commit.
 */
export function withPreviews(
  views: readonly GeneratedComponentView[],
  previews: ReadonlyMap<string, ComponentRenderSuccess>,
  target: ControlTarget | undefined,
): readonly GeneratedComponentView[] {
  if (!target || !previews.size) return views;
  const byPreviews = projections.get(views) ?? new WeakMap();
  projections.set(views, byPreviews);
  const byOwner = byPreviews.get(previews) ?? new Map();
  byPreviews.set(previews, byOwner);
  const owner = `${target.kind}:${target.path}`;
  const shown =
    byOwner.get(owner) ??
    views.map((view) => {
      const preview = previews.get(controlViewKey(view));
      const owned =
        target.kind === "component"
          ? view.variantPath === target.path
          : view.variantPath === undefined;
      return preview && owned ? previewedView(view, preview) : view;
    });
  byOwner.set(owner, shown);
  return shown;
}

const projections = new WeakMap<
  readonly GeneratedComponentView[],
  WeakMap<
    ReadonlyMap<string, ComponentRenderSuccess>,
    Map<string, readonly GeneratedComponentView[]>
  >
>();

/**
 * One previewed view per saved view and accepted render. Every workspace
 * render then hands its frames the same view and usage record; a new record
 * each time would make each mounted frame adopt usage again, which renders
 * the workspace again without end.
 */
const previewedViews = new WeakMap<
  ComponentRenderSuccess,
  WeakMap<GeneratedComponentView, GeneratedComponentView>
>();

function previewedView(
  view: GeneratedComponentView,
  preview: ComponentRenderSuccess,
): GeneratedComponentView {
  const known = previewedViews.get(preview) ?? new WeakMap();
  previewedViews.set(preview, known);
  const shown = known.get(view) ?? {
    ...view,
    path: decodeURIComponent(preview.previewUrl),
    usage: {
      viewport: view.viewport,
      colorScheme: view.colorScheme,
      instances: preview.usage.instances,
      slots: preview.usage.slots,
      ranges: preview.usage.ranges,
      styles: [],
      resources: [],
    },
  };
  known.set(view, shown);
  return shown;
}
