/**
 * Temporary prop editing of the shown entry, and of the components inside
 * it, with cancellable live renders. One render takes the edits of every
 * target together, and each shown frame shows it.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
  type ReactNode,
} from "react";

import type { GeneratedComponentView } from "../components/views.js";

import type { CanvasFramePlan } from "./canvas_frames.js";
import type { CanvasSelected } from "./canvas_selection.js";
import {
  ComponentControlsPanel,
  EditStatus,
  type ControlsFocus,
} from "./component_controls_panel.js";
import {
  controlsMode,
  controlViewKey,
  restartEditing,
  shownProps,
  useInstalledPreviews,
  withPreviews,
  withRenderFailure,
} from "./component_controls_state.js";
import {
  acceptedRender,
  editContextKey,
  EditLifecycle,
  shouldRerender,
} from "./component_edit_lifecycle.js";
import {
  editorState,
  hasEdits,
  noEdits,
  revalidated,
  withAccepted,
  withField,
  withoutField,
  withoutPreviews,
  withReset,
  type ComponentEdits,
} from "./component_edits.js";
import { instanceControls } from "./component_instance_controls.js";
import { useInstanceTarget } from "./component_instance_target.js";
import { useComponentPreviewExpiration } from "./component_preview_expiration.js";
import type { ControlTarget } from "./control_values.js";
import { useLiveEditingStart, useViewerCapabilities } from "./data_context.js";
import {
  ENTRY_EDIT,
  requestOverrides,
  sameOverrides,
  wantedOverrides,
  type EditOverrides,
} from "./edit_overrides.js";
import { useFocusAfter } from "./focus_after.js";
import { editedLayers, type EditedLayers } from "./layers_edited.js";
import {
  useNamedRetryContent,
  useRetryFocus,
  type RetryFocus,
} from "./retry_focus.js";
import type { WorkspaceData } from "./workspace_data.js";

/** Control output consumed by the stage, the Layers tree, and the Props panel. */
export interface ComponentControlsResult {
  /** The targets that hold an edit, which their Layers rows mark. */
  edited: EditedLayers;
  /**
   * The form of the selected component, or none when Props only lists its
   * props: outside Serve, and for a component without controls.
   */
  instancePanel: ReactNode;
  panel: ReactNode;
  /** A render of the edits is in flight; the preview says so. */
  pending: boolean;
  /** The status region of an edit's render, outside the busy preview. */
  previewStatus: ReactNode;
  previewViews: readonly GeneratedComponentView[];
}

/** Own the edit lifecycle of the shown screen, component or variant. */
export function useComponentControls({
  comparing,
  contexts,
  data,
  frames,
  recovery,
  selected,
  target,
  workspaceRef,
}: {
  /**
   * A compare mode shows. Showing one, or leaving it, starts the edits again
   * from the saved props, because a comparison never shows temporary props.
   */
  comparing: boolean;
  contexts: readonly GeneratedComponentView[];
  data: WorkspaceData;
  /** The canvas's frames, on one of which the reader selects a component. */
  frames: readonly CanvasFramePlan[];
  /** The Try again of the Props tab, whose recovery ends on the heading. */
  recovery: RetryFocus;
  selected: CanvasSelected | undefined;
  target: ControlTarget | undefined;
  workspaceRef: RefObject<HTMLElement | null>;
}): ComponentControlsResult {
  const capabilities = useViewerCapabilities();
  const start = useLiveEditingStart();
  const previews = capabilities?.temporaryPreviews;
  const latestPreviews = useRef(previews);
  latestPreviews.current = previews;
  const scope = `${target?.path ?? "none"}/${comparing}`;
  const [stored, setStored] = useState(() => noEdits(scope));
  const initial = useMemo(() => noEdits(scope), [scope]);
  const edits = stored.scope === scope ? stored : initial;
  // The edits that the next change starts from, also before the next commit.
  const latest = useRef(edits);
  latest.current = edits;
  const installed = useInstalledPreviews(edits.previews, previews);
  const heldPreviews = installed.shown;
  const [lifecycle] = useState(() => new EditLifecycle());
  const focus = useFocusAfter<ControlsFocus>("heading");
  const controlsRetry = useRetryFocus();
  const named = useNamedRetryContent(
    useNamedRetryContent(focus.ref, "heading", recovery),
    "heading",
    controlsRetry,
  );
  const pageIds = useRef(new Map<string, string>());
  const editing = previews ? "ready" : start?.status;
  const current = target !== undefined && !target.removed;
  const editable = current && previews !== undefined;
  const contextKey = editContextKey(contexts, previews);
  const cancel = useCallback(() => lifecycle.cancel(), [lifecycle]);
  const previewViews = useMemo(
    () => withPreviews(data.views, heldPreviews, target),
    [data.views, heldPreviews, target],
  );
  const instance = useInstanceTarget({
    edits,
    frames,
    live: current && (previews?.instances ?? editing !== undefined),
    selected,
    views: previewViews,
  });

  const update = useCallback(
    (change: (edits: ComponentEdits) => ComponentEdits) =>
      setStored((kept) => (kept.scope === scope ? change(kept) : kept)),
    [scope],
  );
  const render = useCallback(
    async (overrides: EditOverrides) => {
      const live = latestPreviews.current;
      if (!target || !live || !editable) return;
      const operation = lifecycle.begin();
      update((kept) => ({ ...kept, notice: "pending" }));
      try {
        const results = await Promise.all(
          contexts.map(async (view) => {
            const key = controlViewKey(view);
            const pageId =
              pageIds.current.get(key) ??
              globalThis.crypto.randomUUID().replaceAll("-", "");
            pageIds.current.set(key, pageId);
            const result = await live.render(
              {
                entryPath: target.path,
                viewport: view.viewport,
                colorScheme: view.colorScheme,
                pageId,
                ...requestOverrides(overrides),
              },
              operation.signal,
            );
            return [key, result] as const;
          }),
        );
        // A render of a Serve that no longer shows settles nothing.
        if (!operation.current()) return;
        if (
          live.deploymentId === latestPreviews.current?.deploymentId &&
          acceptedRender(results, latestPreviews.current)
        ) {
          installed.renderedBy(live);
          update((kept) => withAccepted(kept, overrides, results));
        } else update((kept) => ({ ...kept, notice: undefined }));
      } catch (error) {
        if (operation.current())
          update((kept) => withRenderFailure(kept, error));
      }
    },
    [contexts, editable, lifecycle, target, update],
  );

  /** Show the changed edits, and render them where the previews show others. */
  const apply = useCallback(
    (next: ComponentEdits, immediate: boolean, again = false) => {
      if (!editable) return;
      cancel();
      const wanted = wantedOverrides(next.targets);
      const shown = wanted.size ? next : withoutPreviews(next);
      latest.current = shown;
      setStored(shown);
      if (wanted.size && (again || !sameOverrides(wanted, next.rendered)))
        lifecycle.schedule(immediate, () => void render(wanted));
    },
    [cancel, editable, lifecycle, render],
  );

  useEffect(() => {
    if (stored.scope === scope) return;
    cancel();
    setStored(initial);
  }, [cancel, initial, scope, stored.scope]);
  useEffect(() => () => cancel(), [cancel]);
  const expire = useCallback(
    () => update((kept) => ({ ...withoutPreviews(kept), notice: "expired" })),
    [update],
  );
  useComponentPreviewExpiration({
    onExpired: expire,
    previews: heldPreviews,
    temporaryPreviews: previews,
    workspaceRef,
  });
  const targets = useRef(new Map<string, ControlTarget>());
  targets.current = new Map([
    ...(target ? [[ENTRY_EDIT, target] as const] : []),
    ...(instance?.target ? [[instance.key, instance.target] as const] : []),
  ]);
  const previousContext = useRef(contextKey);
  useEffect(() => {
    const previous = previousContext.current;
    previousContext.current = contextKey;
    if (!shouldRerender(previous, contextKey, hasEdits(edits), editable))
      return;
    const checked = [...targets.current].reduce(
      (kept, [key, shown]) => revalidated(kept, key, shown),
      edits,
    );
    apply(checked, true, true);
  }, [apply, contextKey, editable, edits]);

  // Each recovery action removes its own button, so focus moves to the
  // panel heading, the first field, or the status that replaces it.
  const reset = (key: string) => {
    apply(withReset(latest.current, key), true);
    focus.request("heading");
  };
  const retry = () => {
    const wanted = wantedOverrides(latest.current.targets);
    if (!wanted.size) return;
    cancel();
    focus.request("heading");
    void render(wanted);
  };
  const restart = restartEditing(start, focus);
  const form = (key: string, shown: ControlTarget) => (
    <ComponentControlsPanel
      focus={named}
      mode={controlsMode(shown, editing)}
      onChange={(name, field, immediate) =>
        apply(withField(latest.current, key, shown, name, field), immediate)
      }
      onReset={() => reset(key)}
      onRetry={retry}
      onStart={restart}
      onUndo={(name) =>
        apply(withoutField(latest.current, key, shown, name), true)
      }
      preview={shownProps(contexts, heldPreviews)}
      state={editorState(edits, key, shown)}
      target={shown}
    />
  );
  const pending = edits.notice === "pending";
  const edited = useMemo(
    () => editedLayers(edits.targets, target),
    [edits.targets, target?.kind, target?.path],
  );
  return {
    edited,
    instancePanel: instanceControls({ focus: controlsRetry, form, instance }),
    panel: target ? form(ENTRY_EDIT, target) : null,
    pending,
    previewStatus: <EditStatus pending={pending} />,
    previewViews,
  };
}
