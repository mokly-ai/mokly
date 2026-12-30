/**
 * The right panel of a page, a Markdown document, a use case, or a removed
 * page or document. None of them has anything to inspect, so the panel has
 * no Inspect tab. The Browse tab holds the entry's head. A use case adds its
 * Frames filter, which chooses the viewports and the schemes of every step,
 * with the Highlight components switch of `use_case_inspection.ts`.
 * The Changes section shows only where it has something to say: the changed
 * CSS files of a page, or the changed steps of a use case. It has no compare
 * modes. Each page starts its own details, so no page takes over the open
 * fold or the open cards of another. An embedded root keeps the Dark preview control of a document's one preview scheme in the
 * head.
 */

import { Fragment, useMemo } from "react";

import type { CatalogueUseCase } from "@mokly/model";
import { ChangeStatus, type ChangeStatusValue } from "@mokly/ui/change-status";
import type { FramesToggleName } from "@mokly/ui/frames-filter";
import { IconButton } from "@mokly/ui/icon-control";
import { WorkspaceIcon } from "@mokly/ui/icons";
import { InspectPanel } from "@mokly/ui/inspect-panel";
import { MetadataRow } from "@mokly/ui/metadata-row";

import { useCaseFrames } from "./canvas_use_case_frames.js";
import type { Catalogue } from "./catalogue.js";
import { EntryChangesSection } from "./changes_section.js";
import type { ShellContext } from "./context.js";
import { shownViewports, type FramesChoice } from "./frames_filter.js";
import {
  InspectFrames,
  type FramesHighlightControl,
} from "./inspect_frames.js";
import { EntryInspectHead } from "./inspect_head.js";
import { pageDetails } from "./page_evidence.js";
import type { PageComparisonEvidence } from "./page_evidence_data.js";
import { EntryRightPanel, useShownPanelTab } from "./right_panel.js";
import { useLatestShellStore, useShellStore } from "./store_context.js";
import type { RouteTarget } from "./target.js";
import { useCaseDetails } from "./use_case_evidence.js";

/**
 * A use case's own Frames choice, how its filter changes it, and its
 * Highlight components switch.
 */
interface UseCaseControl {
  choice: FramesChoice;
  choose(name: FramesToggleName, checked: boolean): void;
  highlight: FramesHighlightControl;
}

/** An embedded root's Dark preview control of a document's one scheme. */
function DarkPreview() {
  const store = useShellStore();
  const latest = useLatestShellStore(store);
  const dark = store.state.selection.colorScheme === "dark";
  return useMemo(
    () => (
      <MetadataRow label="Preview">
        <IconButton
          label="Dark preview"
          mark="data-workspace-scheme"
          onClick={() =>
            latest.current.selectColorScheme(dark ? "light" : "dark")
          }
          pressed={dark}
          title="Dark preview"
        >
          <WorkspaceIcon name="scheme" />
        </IconButton>
      </MetadataRow>
    ),
    [dark, latest],
  );
}

/** Whether any step's screen has a dark view of a chosen viewport. */
function stepsHaveDark(
  catalogue: Catalogue,
  useCase: CatalogueUseCase,
  choice: FramesChoice,
): boolean {
  const viewports = shownViewports(choice);
  return useCase.steps.some((step) =>
    catalogue.publicModel.screens
      .find((screen) => screen.path === step.screenPath)
      ?.views.some(
        (view) =>
          viewports.includes(view.viewport) && view.colorScheme === "dark",
      ),
  );
}

/** The Frames section of a use case, of its own choice. */
function StepFrames({
  browse,
  catalogue,
  entry,
  useCase,
}: {
  browse: boolean;
  catalogue: Catalogue;
  entry: CatalogueUseCase;
  useCase: UseCaseControl;
}) {
  const { choice, choose, highlight } = useCase;
  const hasDark = stepsHaveDark(catalogue, entry, choice);
  return (
    <InspectFrames
      browse={browse}
      highlight={highlight}
      model={{
        changed: [],
        // Without a dark view, every step shows its Light view.
        choice: { ...choice, light: choice.light || !hasDark },
        count: useCaseFrames(
          catalogue.publicModel.screens,
          entry,
          choice,
        ).filter(({ hidden }) => !hidden).length,
        hasDark,
        viewports: true,
      }}
      onToggle={choose}
    />
  );
}

export function TargetPanel({
  catalogue,
  context,
  page,
  status,
  target,
  useCase,
}: {
  catalogue: Catalogue;
  context: ShellContext;
  /** A current page's comparison facts. */
  page: PageComparisonEvidence | undefined;
  status: ChangeStatusValue | undefined;
  target: RouteTarget;
  useCase?: UseCaseControl | undefined;
}) {
  const tab = useShownPanelTab(false);
  const entry = target.entry;
  const details =
    entry.kind === "use-case" && useCase
      ? useCaseDetails(catalogue, entry)
      : pageDetails(page);
  return (
    <EntryRightPanel
      browse={
        <InspectPanel>
          <EntryInspectHead
            aside={
              entry.kind === "document" &&
              context.embedded &&
              catalogue.hasDarkFragments ? (
                <DarkPreview />
              ) : undefined
            }
            catalogue={catalogue}
            entry={entry}
            status={status ? <ChangeStatus status={status} /> : undefined}
          />
          {details ? (
            <EntryChangesSection
              details={<Fragment key={entry.path}>{details}</Fragment>}
            />
          ) : null}
          {entry.kind === "use-case" && useCase ? (
            <StepFrames
              browse={tab === "browse"}
              catalogue={catalogue}
              entry={entry}
              useCase={useCase}
            />
          ) : null}
        </InspectPanel>
      }
    />
  );
}
