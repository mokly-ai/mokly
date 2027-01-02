/**
 * Highlight components of a use case, over the workspace's highlight: each
 * shown step frame draws the outermost components of its step's screen. A use
 * case has no Inspect to select into, so its labels take no `onLabel`: they
 * only draw, and the clicks over them reach the page. The compact layout
 * shows one step frame, so the highlight follows the picked frame. A step
 * whose screen has no view of a chosen viewport shows no page, so the
 * highlight leaves it out.
 */

import { useMemo, useRef, type ReactNode } from "react";

import type { ShellCatalogueRoutedEntry } from "../catalogue/scoped_types.js";
import { generatedViews } from "../components/views.js";

import {
  useCaseFrames,
  type UseCaseFramePlan,
} from "./canvas_use_case_frames.js";
import type { Catalogue } from "./catalogue.js";
import { useRouteDelivery } from "./data_context.js";
import type { FramesChoice } from "./frames_filter.js";
import type { HighlightCanvas } from "./highlight_focus.js";
import type { FramesHighlightControl } from "./inspect_frames.js";
import { namedComponents } from "./public_workspace.js";
import { useShownPanelTab } from "./right_panel.js";
import { useShellRoot } from "./root_context.js";
import type { InspectedEntry, InspectedView } from "./workspace_data.js";
import { useWorkspaceInspection } from "./workspace_inspection.js";

/** A use case's canvas selects nothing, as in the Browse tab. */
const NO_SELECTION: HighlightCanvas = {
  mode: "browse",
  picks: { sessions: new Map(), state: { selected: undefined } },
};

/** The view of its step's screen that a step frame shows, if it shows one. */
function stepView({ entry, step, view }: UseCaseFramePlan): InspectedView[] {
  return generatedViews(entry)
    .filter(
      ({ colorScheme, viewport }) =>
        colorScheme === view?.colorScheme && viewport === view.viewport,
    )
    .map((shown) => ({
      ...shown,
      step: { index: step.index, screenPath: entry.path },
    }));
}

export function useUseCaseInspection({
  catalogue,
  choice,
  entry,
  owner,
  picked,
}: {
  catalogue: Catalogue;
  /** The viewports and the schemes that every step shows. */
  choice: FramesChoice;
  /** The routed current entry. One that is no use case has no highlight. */
  entry: ShellCatalogueRoutedEntry | undefined;
  /** The path of the routed entry: another one ends the highlight. */
  owner: string;
  /** The key of the step frame that the compact layout shows alone. */
  picked: string | undefined;
}): { highlight: FramesHighlightControl; overlay: ReactNode } {
  const model = catalogue.publicModel;
  const shown = useMemo(
    () =>
      entry?.kind === "use-case"
        ? useCaseFrames(model.screens, entry, choice).filter(
            ({ hidden, key }) =>
              !hidden && (picked === undefined || key === picked),
          )
        : [],
    [choice, entry, model, picked],
  );
  const views = useMemo(() => shown.flatMap(stepView), [shown]);
  const data = useMemo<InspectedEntry>(
    () => ({
      components: shown.length ? namedComponents(model) : [],
      entry: { path: owner },
      removed: false,
      viewUsagePending: shown.some(
        ({ view }) => view?.usage.status === "omitted",
      ),
    }),
    [model, owner, shown],
  );
  const highlightRef = useRef<HTMLInputElement>(null);
  const ownRegion = useRef<HTMLElement>(null);
  const inspection = useWorkspaceInspection({
    browse: useShownPanelTab(false) === "browse",
    canvas: NO_SELECTION,
    comparisonActive: false,
    data,
    delivery: useRouteDelivery(),
    highlightRef,
    invalidSelection: false,
    owner,
    views,
    workspaceRef: useShellRoot()?.elements.main ?? ownRegion,
  });
  return {
    highlight: {
      onHighlight: inspection.toggle,
      ref: highlightRef,
      state: {
        active: inspection.highlighting,
        available: inspection.available,
        reason: inspection.reason,
      },
    },
    overlay: inspection.overlay,
  };
}
