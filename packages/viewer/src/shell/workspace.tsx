/**
 * One bounded component/screen workspace: the canvas with its frames, and
 * the right panel with Browse, Inspect, Changes, and the host's tab. The
 * compact layout's entry bar names the entry over the canvas and picks its
 * one frame, and the pill above the dock names the canvas selection.
 */

import { Fragment, useMemo, useRef } from "react";

import { ChangeStatus } from "@mokly/ui/change-status";
import { WorkspaceLayout } from "@mokly/ui/workspace-layout";

import { canvasEditContexts, withEditPreviews } from "./canvas_frames.js";
import type { CanvasMode } from "./canvas_modes.js";
import { usePreviousVersionLabel } from "./canvas_removed_section.js";
import type { Catalogue } from "./catalogue.js";
import { branchPoints } from "./catalogue_branch_point.js";
import { useComparedFrameChoice } from "./comparison_compared_frame.js";
import {
  comparisonFrames,
  comparisonOffered,
} from "./comparison_eligible_frames.js";
import { comparisonEligibilityKnown } from "./comparison_intent.js";
import { useComponentControls } from "./component_controls.js";
import type { ShellContext } from "./context.js";
import { controlTarget } from "./control_values.js";
import { ShellEntryBar } from "./entry_bar.js";
import { targetHead } from "./head.js";
import { removedPreviewData } from "./previews.js";
import { useRetryFocus } from "./retry_focus.js";
import { useShownPanelTab } from "./right_panel.js";
import { useShellStore } from "./store_context.js";
import { useComparison } from "./use_comparison.js";
import { useWorkspaceComparison } from "./workspace_comparison.js";
import { useActiveWorkspace } from "./workspace_context.js";
import type { WorkspaceData } from "./workspace_data.js";
import { workspaceEvidenceEntry, workspaceKey } from "./workspace_entry.js";
import { workspaceInspectable } from "./workspace_inspect.js";
import { useWorkspaceInspection } from "./workspace_inspection.js";
import { WorkspacePanel } from "./workspace_panel.js";
import { useWorkspacePicks } from "./workspace_picks.js";
import { WorkspacePreview } from "./workspace_preview.js";
import { useWorkspaceSelection } from "./workspace_selection_view.js";
import { WorkspaceStage } from "./workspace_stage.js";
import { selectedChangedViews } from "./workspace_views_data.js";

/** Render a routed screen or component with its evidence and inspection tools. */
export function ComponentWorkspace({
  catalogue,
  context,
  entry,
}: {
  catalogue: Catalogue;
  context: ShellContext;
  entry: WorkspaceData["entry"];
}) {
  const store = useShellStore();
  const workspaceRef = useRef<HTMLElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const highlightRef = useRef<HTMLInputElement>(null);
  const workspace = useActiveWorkspace();
  if (!workspace) throw new Error("The active workspace is unavailable.");
  const { data, selection, resolvedView, presentation } = workspace;
  // The entry state's owner: screens share the workspace, under `entry_owner.ts`.
  const owner = workspaceKey(catalogue, entry);
  const variant = selection.variant;
  const variantPath = variant?.value.path;
  const previousPath = branchPoints(catalogue).previousPath(
    variant?.value ?? entry,
  );
  const changedViews = selectedChangedViews(
    workspaceEvidenceEntry(data),
    data.changedViews,
    variantPath,
  );
  const savedViews = resolvedView.views;
  const set = entry.kind === "component";
  // The tab needs the canvas's frames, which decide a set's compare, so a
  // click and the Escape key read the views' canvas mode when they arrive.
  const mode = useRef<CanvasMode>("browse");
  const { canvas, chooseFrame, chosenRow, picks, wide } = useWorkspacePicks({
    data,
    entry,
    mode: () => mode.current,
    owner,
  });
  const choice = useComparedFrameChoice(owner);
  const historical = data.removed || variant?.removed === true;
  // A removed entry has no live frames, so its own row compares alone.
  const compared = historical
    ? undefined
    : comparisonFrames(data, catalogue.publicModel.details, canvas.frames);
  const offered = comparisonOffered({
    comparisons: data.comparisons,
    frames: compared,
    routedEligible: presentation.comparisonEligible,
    set,
  });
  const changes =
    store.context.changedEntries?.includes(entry.path) === true || offered;
  const tab = useShownPanelTab({
    changes,
    inspect: workspaceInspectable(data),
  });
  const settled = comparisonEligibilityKnown(
    catalogue.publicModel.changesStatus,
    workspace.detailDelivery,
  );
  const comparison = useComparison({
    ...(choice.chosen === undefined ? {} : { comparedFrame: choice.chosen }),
    effectiveColorScheme: resolvedView.colorScheme,
    eligible: offered,
    eligibilityKnown: settled,
    ...(compared ? { frames: compared } : {}),
    historical,
    entryId: variantPath ?? entry.path,
    ...(data.component ? { owner: data.component.path } : {}),
  });
  // Only Changes shows the chosen compare mode, so the other tabs see the
  // current frames, and the mode and the loaded comparison stay for Changes.
  const comparing = tab === "changes" && comparison.mode !== "current";
  const picked = picks.state;
  // Props on a variant set edit the variant of the selected frame.
  const editTarget = controlTarget(
    entry,
    set ? chosenRow : variant,
    data.removed,
  );
  // An edit renders each shown frame of the edited screen or row.
  const editRow =
    editTarget?.kind === "component" ? editTarget.path : undefined;
  const contexts = useMemo(
    () => canvasEditContexts(data.views, canvas.frames, editRow, savedViews),
    [canvas.frames, data.views, editRow, savedViews],
  );
  const propsRecovery = useRetryFocus(owner);
  const controls = useComponentControls({
    comparing,
    contexts,
    data,
    frames: canvas.frames,
    owner,
    recovery: propsRecovery,
    selected: picked.selected,
    target: editTarget,
    workspaceRef,
  });
  const edited = useMemo(
    () => withEditPreviews(canvas.frames, controls.previewViews),
    [canvas.frames, controls.previewViews],
  );
  const views = useWorkspaceSelection({
    chooseFrame,
    data,
    edited: controls.edited,
    frames: edited,
    owner,
    picks,
    previewViews: controls.previewViews,
    removedRow: chosenRow?.removed ? chosenRow : undefined,
    tab,
    wide,
  });
  mode.current = views.mode;
  const inspection = useWorkspaceInspection({
    workspaceRef,
    highlightRef,
    browse: tab === "browse",
    canvas: { mode: views.mode, picks },
    comparisonActive: comparing,
    data,
    invalidSelection: Boolean(data.removed || variant?.removed),
    onLabel: views.selectLabel,
    owner,
    views: views.shown,
  });
  const target = { kind: "entry" as const, entry };
  const head = targetHead(catalogue, target);
  const headStatus =
    data.component?.path === entry.path ? data.status : presentation.status;
  const compare = useWorkspaceComparison({
    choice,
    compared,
    comparison,
    data,
    frames: views.frames,
    head,
    status: headStatus,
    usingChanged: presentation.usingChanged,
    variant,
  });
  const preview = data.removed
    ? removedPreviewData(catalogue, context, entry)
    : undefined;
  const scheme = store.state.selection.colorScheme;
  const previous = usePreviousVersionLabel(preview, scheme);
  const stage = (
    <WorkspaceStage
      canvas={{
        ...views.canvas,
        fitKey: canvas.fitKey,
        // Each frame is marked when the canvas draws it selected.
        frames: views.frames,
        status: headStatus,
      }}
      catalogue={catalogue}
      context={context}
      data={data}
      target={target}
      variantRemoved={variant?.removed ?? false}
    />
  );

  return (
    <WorkspaceLayout
      busy={controls.pending}
      entryBar={
        <ShellEntryBar
          component={entry.kind === "component"}
          key={`${owner}:bar`}
          picker={canvas.picker}
          quietLabel={previous.label}
          status={<ChangeStatus status={headStatus} />}
          title={head.title}
        />
      }
      overlay={
        <Fragment key={`${owner}:overlay`}>
          {inspection.overlay}
          {views.pill}
        </Fragment>
      }
      panel={
        <WorkspacePanel
          key={`${owner}:panel`}
          input={{
            catalogue,
            marks: {
              changes: store.state.selection.view === "changes",
              context: store.context,
            },
            changes,
            compare,
            compared: comparison.loaded !== undefined,
            controls,
            data,
            delivery: workspace.detailDelivery,
            eligible: offered,
            frames: {
              changed: changedViews,
              choice: canvas.choice,
              count: canvas.shownCount,
              hasDark: canvas.hasDark,
              viewports: !set,
            },
            highlight: {
              onHighlight: inspection.toggle,
              ref: highlightRef,
              state: {
                active: inspection.highlighting,
                available: inspection.available,
                reason: inspection.reason,
              },
            },
            layers: views.layers,
            onFrames: views.toggleFrames,
            previousPath,
            propsFocus: propsRecovery,
            removedScreen: preview !== undefined,
            reveal: picked.reveal,
            routed: entry,
            selectHolder: views.selectHolder,
            selection: views.details,
            set: set
              ? { ...views.set, chosen: chosenRow?.value.path }
              : undefined,
            settled,
            status: headStatus,
            target: editTarget,
            variantPath,
          }}
        />
      }
      previewRef={previewRef}
      preview={
        <WorkspacePreview
          compare={compare.canvas}
          onShown={previous.onShown}
          owner={owner}
          preview={preview}
          previewRef={previewRef}
          shown={tab === "changes"}
          stage={stage}
        />
      }
      previewStatus={controls.previewStatus}
      ref={workspaceRef}
    />
  );
}
