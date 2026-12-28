/**
 * The right panel of a screen's or a component's workspace. The Browse tab
 * holds the entry's head, its Changes section, its variants, the Frames
 * filter, and Used by, and Inspect the Layers tree and the canvas selection;
 * a removed screen's previous version has no Inspect. The Changes section
 * shows while the workspace offers its compare modes, as a variant set does
 * while a shown row compares. It holds the host's slot, the compare modes and
 * the comparison details, which list each compared frame's outcome.
 */

import { ChangeStatus } from "@mokly/ui/change-status";
import type { FramesToggleName } from "@mokly/ui/frames-filter";
import type { InspectSelectionState } from "@mokly/ui/inspect-selection";

import type { GeneratedComponentView } from "../components/views.js";

import type { Catalogue } from "./catalogue.js";
import { EntryChangesSection } from "./changes_section.js";
import { useCompareModes } from "./compare_modes.js";
import type { ComponentControlsResult } from "./component_controls_state.js";
import type { ControlTarget } from "./control_values.js";
import type { DetailDelivery } from "./data_requests.js";
import type {
  FramesHighlightControl,
  FramesSectionModel,
} from "./inspect_frames.js";
import { EntryInspectHead } from "./inspect_head.js";
import {
  screenVariants,
  setVariants,
  type VariantMarks,
} from "./inspect_variants.js";
import type { RetryFocus } from "./retry_focus.js";
import { EntryRightPanel, useShownPanelTab } from "./right_panel.js";
import type { EntryStatus } from "./view_status.js";
import { WorkspaceBrowse } from "./workspace_browse.js";
import type { WorkspaceComparison } from "./workspace_comparison.js";
import type { WorkspaceData } from "./workspace_data.js";
import { WorkspaceEvidence } from "./workspace_evidence.js";
import { WorkspaceInspect, workspaceInspectable } from "./workspace_inspect.js";
import type { WorkspaceLayersInput } from "./workspace_layers.js";
import { WorkspacePropsSection } from "./workspace_props.js";
import { useCaseRows, WorkspaceUsage } from "./workspace_usage.js";

/** What the workspace gives its right panel. */
export interface WorkspacePanelInput {
  catalogue: Catalogue;
  /** What Variants marks its rows by: the change context and the filter. */
  marks: VariantMarks;
  /** The compare on the canvas, whose modes and outcomes the section shows. */
  compare: WorkspaceComparison;
  /** The edit forms: of the entry on a selected frame, and of a selected component. */
  controls: Pick<ComponentControlsResult, "instancePanel" | "panel">;
  data: WorkspaceData;
  delivery: DetailDelivery;
  /** The evidence of a loaded comparison, which the details show. */
  compared: boolean;
  frames: FramesSectionModel;
  highlight: FramesHighlightControl;
  /**
   * Inspect's Layers tree, with the view of its current frame, which Props
   * reads.
   */
  layers: WorkspaceLayersInput & { view: GeneratedComponentView | undefined };
  /**
   * Whether the workspace offers its compare modes, as a variant set does
   * while a shown row compares.
   */
  offered: boolean;
  onFrames(name: FramesToggleName, checked: boolean): void;
  previousPath: string | undefined;
  propsFocus: RetryFocus;
  /** The routed entry, which the head and the variants name. */
  routed: WorkspaceData["entry"];
  reveal: number;
  /** Select a selected element's holding component, from its chip. */
  selectHolder: (() => void) | undefined;
  selection: InspectSelectionState;
  /** A variant set's chosen row, and how a reader chooses one. */
  set: { chosen: string | undefined; choose(path: string): void } | undefined;
  settled: boolean;
  status: EntryStatus | undefined;
  target: ControlTarget | undefined;
  variantPath: string | undefined;
}

/**
 * The comparison details, which list each compared frame's outcome. They wait
 * for the entry's detail, because the index alone gives no fact.
 */
function Evidence({ input }: { input: WorkspacePanelInput }) {
  if (input.delivery.status !== "ready") return null;
  return (
    <WorkspaceEvidence
      compared={input.compared}
      data={input.data}
      outcomes={input.compare.outcomes}
      {...(input.previousPath ? { previousPath: input.previousPath } : {})}
      {...(input.variantPath ? { variantPath: input.variantPath } : {})}
    />
  );
}

export function WorkspacePanel({ input }: { input: WorkspacePanelInput }) {
  const { data } = input;
  const tab = useShownPanelTab(workspaceInspectable(data));
  const modes = useCompareModes({
    compare: input.compare,
    offered: input.offered,
    selected: tab === "browse",
  });
  const component = data.entry.kind === "component";
  return (
    <EntryRightPanel
      browse={
        <WorkspaceBrowse
          shown={tab === "browse"}
          model={{
            changes: input.offered ? (
              <EntryChangesSection
                details={<Evidence input={input} />}
                modes={modes}
              />
            ) : undefined,
            frames: input.frames,
            head: (
              <EntryInspectHead
                catalogue={input.catalogue}
                entry={input.routed}
                status={
                  <ChangeStatus
                    mark="data-workspace-status"
                    status={input.status}
                  />
                }
              />
            ),
            highlight: input.highlight,
            onFrames: input.onFrames,
            usage: (
              <WorkspaceUsage
                data={data}
                delivery={input.delivery}
                // Another entry's list starts with its first rows again.
                key={input.routed.path}
                useCases={useCaseRows(input.catalogue, input.routed)}
              />
            ),
            variants: input.set
              ? setVariants(
                  input.catalogue,
                  data.variants,
                  input.set.chosen,
                  input.set.choose,
                  input.marks,
                )
              : screenVariants(input.catalogue, input.routed, input.marks),
          }}
        />
      }
      inspect={
        workspaceInspectable(data) ? (
          <WorkspaceInspect
            model={{
              layers: input.layers,
              onSelectHolder: input.selectHolder,
              props:
                input.selection.kind === "instance" ? (
                  input.controls.instancePanel
                ) : (
                  <WorkspacePropsSection
                    controls={input.controls.panel}
                    data={data}
                    delivery={input.delivery}
                    focus={input.propsFocus}
                    target={input.target}
                    unavailable={
                      !component && input.layers.view?.usage === undefined
                    }
                  />
                ),
              reveal: input.reveal,
              selection: input.selection,
              shown: tab === "inspect",
            }}
          />
        ) : undefined
      }
      settled={input.settled}
    />
  );
}
