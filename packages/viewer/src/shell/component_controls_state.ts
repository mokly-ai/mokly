/** Shared state and scope helpers for temporary prop editing. */

import { useRef } from "react";

import { decodeProps } from "../components/codec.js";
import {
  ComponentRenderError,
  type ComponentRenderSuccess,
} from "../components/render_types.js";
import type { GeneratedComponentView } from "../components/views.js";

import type { EditingStatus } from "./component_live_start.js";
import { WHOLE_PROPS_ERROR, type ControlTarget } from "./control_values.js";
import type { LiveEditingStart, TemporaryPreviews } from "./data_context.js";

const NO_PREVIEWS: ReadonlyMap<string, ComponentRenderSuccess> = new Map();

/**
 * The previews of the edits while the Serve that rendered them is installed,
 * and the call that names the Serve of an accepted render. After a change of
 * source the frames show the new source, and the edits stay until a render
 * of the new Serve shows them again.
 */
export function useInstalledPreviews(
  previews: ReadonlyMap<string, ComponentRenderSuccess>,
  installed: TemporaryPreviews | undefined,
): {
  shown: ReadonlyMap<string, ComponentRenderSuccess>;
  renderedBy(live: TemporaryPreviews): void;
} {
  const rendered = useRef<string>(undefined);
  return {
    shown:
      rendered.current !== undefined &&
      rendered.current === installed?.deploymentId
        ? previews
        : NO_PREVIEWS,
    renderedBy: (live) => {
      rendered.current = live.deploymentId;
    },
  };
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
