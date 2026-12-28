/**
 * Temporary prop editing of the shown entry, and of the components inside
 * it, with cancellable live renders. One render takes the edits of every
 * target together, and each shown frame shows it.
 */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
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
  withPreviews,
  withRenderFailure,
  type ComponentControlsResult,
} from "./component_controls_state.js";
import { checkedOverrides, withoutRender } from "./component_edit_checks.js";
import {
  acceptedRender,
  editContextKey,
  EditLifecycle,
  useContextRerender,
} from "./component_edit_lifecycle.js";
import {
  editorState,
  hasEdits,
  noEdits,
  onDeployment,
  withAccepted,
  withField,
  withoutField,
  withoutPreviews,
  withReset,
  type ComponentEdits,
} from "./component_edits.js";
import { instanceControls } from "./component_instance_controls.js";
import { useInstanceTarget } from "./component_instance_target.js";
import { useHeldEdits } from "./component_live_start.js";
import { useComponentPreviewExpiration } from "./component_preview_expiration.js";
import type { ControlTarget } from "./control_values.js";
import {
  useLiveDeployment,
  useLiveEditingStart,
  useViewerCapabilities,
} from "./data_context.js";
import {
  ENTRY_EDIT,
  requestOverrides,
  sameOverrides,
  type EditOverrides,
} from "./edit_overrides.js";
import { useOwnedState, useOwnerChange } from "./entry_owner.js";
import { useFocusAfter } from "./focus_after.js";
import { editedLayers } from "./layers_edited.js";
import {
  useNamedRetryContent,
  useRetryFocus,
  type RetryFocus,
} from "./retry_focus.js";
import type { WorkspaceData } from "./workspace_data.js";

/** Own the edit lifecycle of the shown screen, component or variant. */
export function useComponentControls({
  comparing,
  contexts,
  data,
  frames,
  owner,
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
  /** The owner of the entry's state, whose page ids and renders a switch drops. */
  owner: string;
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
  const deployment = useLiveDeployment();
  const [stored, setStored] = useOwnedState(owner, () =>
    noEdits(scope, deployment),
  );
  const edits =
    stored.scope === scope
      ? onDeployment(stored, deployment)
      : noEdits(scope, deployment);
  if (edits !== stored) setStored(edits);
  // The edits that the next change starts from, also before the next commit.
  const latest = useRef(edits);
  latest.current = edits;
  const heldPreviews = edits.previews;
  const [lifecycle] = useState(() => new EditLifecycle());
  const focus = useFocusAfter<ControlsFocus>("heading", owner);
  const controlsRetry = useRetryFocus(owner);
  const named = useNamedRetryContent(
    useNamedRetryContent(focus.ref, "heading", recovery),
    "heading",
    controlsRetry,
  );
  const pageIds = useRef(new Map<string, string>());
  useOwnerChange(owner, () => (pageIds.current = new Map()));
  const drop = useCallback(
    () => setStored(noEdits(scope, deployment)),
    [scope, deployment, setStored],
  );
  const held = useHeldEdits(previews !== undefined, drop);
  const editing = previews ? "ready" : (start?.status ?? held.editing);
  const current = target !== undefined && !target.removed;
  const editable = current && (previews !== undefined || held.holds);
  const contextKey = editContextKey(contexts, previews);
  const cancel = useCallback(() => lifecycle.cancel(), [lifecycle]);
  const previewViews = useMemo(
    () => withPreviews(data.views, heldPreviews, target),
    [data.views, heldPreviews, target],
  );
  const { instance, schemas } = useInstanceTarget({
    edits,
    frames,
    live: current && (previews?.instances ?? editing !== undefined),
    selected,
    views: previewViews,
  });
  const installed = useRef(schemas);
  installed.current = schemas;

  const update = useCallback(
    (change: (edits: ComponentEdits) => ComponentEdits) =>
      setStored((kept) =>
        kept.scope === scope && kept.deploymentId === deployment
          ? change(kept)
          : kept,
      ),
    [scope, deployment, setStored],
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
        )
          update((kept) => withAccepted(kept, overrides, results));
        else update((kept) => ({ ...kept, notice: undefined }));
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
      const wanted = checkedOverrides(next, installed.current);
      const shown = wanted.size ? next : withoutRender(next, installed.current);
      latest.current = shown;
      setStored(shown);
      if (!wanted.size || (!again && sameOverrides(wanted, next.rendered)))
        return;
      if (latestPreviews.current)
        lifecycle.schedule(immediate, () => void render(wanted));
      else held.request();
    },
    [cancel, editable, held, lifecycle, render, setStored],
  );

  useLayoutEffect(() => cancel(), [cancel, deployment, owner, scope]);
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
  useContextRerender({
    apply,
    contextKey,
    editable,
    edits,
    entry: target,
    schemas,
  });

  // Each recovery action removes its own button, so focus moves to the
  // panel heading, the first field, or the status that replaces it.
  const reset = (key: string) => {
    apply(withReset(latest.current, key), true);
    focus.request("heading");
  };
  const retry = () => {
    const wanted = checkedOverrides(latest.current, schemas);
    if (!wanted.size) return;
    cancel();
    focus.request("heading");
    void render(wanted);
  };
  const restart = restartEditing(start ?? held.start, focus);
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
      reason={held.reason}
      state={editorState(edits, key, shown)}
      target={shown}
    />
  );
  const pending = edits.notice === "pending" || (held.holds && hasEdits(edits));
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
