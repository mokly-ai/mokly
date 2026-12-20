/**
 * Inspect for a screen's or a component's workspace, in the order of the
 * inspector design: the Layers tree at the top, and under its separator the
 * details, which scroll apart from it: Selection, and the folded Props and
 * Usage. A removed screen's previous version has no current bindings, props
 * or usage, so it has no Inspect; a removed variant of a set keeps its saved
 * props and its own lists. A request to show the selection scrolls the
 * details to their Selection section, and only the details: the tree, the
 * shell around it, and the host's page stay in place. A request that arrives
 * while another tab shows, such as a frame chosen in the Browse tab's
 * Variants, waits until Inspect shows, so the shown tab keeps its place. The
 * Layers model of the frame that Inspect lists gives the tree's head and
 * Selection one element-details line, so Selection says that element details
 * load, or that a selected instance's frame has none, below its head
 * whenever the head says so.
 */

import { useEffect, useRef, type ReactNode } from "react";

import { InspectFold, InspectPanel } from "@mokly/ui/inspect-panel";
import {
  InspectSelection,
  type InspectSelectionState,
} from "@mokly/ui/inspect-selection";
import { InspectSplit } from "@mokly/ui/layers-tree";

import { scrollToStartWithin } from "./scroll_within.js";
import { useFrameLayers } from "./use_frame_layers.js";
import type { WorkspaceData } from "./workspace_data.js";
import {
  WorkspaceLayers,
  type WorkspaceLayersInput,
} from "./workspace_layers.js";

/** A folded section's content and its count, where one is known. */
export interface InspectFoldModel {
  body: ReactNode;
  count?: number | undefined;
}

/** What the workspace's Inspect shows. */
export interface WorkspaceInspectModel {
  /** The Layers tree of the frame that Inspect lists. */
  layers: WorkspaceLayersInput;
  /** Select the holding component of a selected element, from its chip. */
  onSelectHolder?: (() => void) | undefined;
  props: InspectFoldModel;
  /** Counts the requests to scroll Inspect to Selection. */
  reveal: number;
  selection: InspectSelectionState;
  /** Whether the panel shows Inspect, whose Selection a request scrolls to. */
  shown: boolean;
  usage: InspectFoldModel;
}

/**
 * Whether the workspace's entry has Inspect: every screen and component but
 * a removed screen's previous version, which has nothing to inspect.
 */
export function workspaceInspectable(data: WorkspaceData): boolean {
  return data.removed !== true || data.entry.kind === "component";
}

export function WorkspaceInspect({ model }: { model: WorkspaceInspectModel }) {
  const selection = useRef<HTMLElement>(null);
  const { layers, reveal, shown } = model;
  const tree = useFrameLayers(layers.frame, layers.titles);
  // The last request that scrolled Selection. A hidden Selection has no
  // box, so a request waits while Inspect hides.
  const revealed = useRef(0);
  useEffect(() => {
    const section = selection.current;
    if (!shown || reveal <= revealed.current || !section) return;
    revealed.current = reveal;
    scrollToStartWithin(section);
  }, [reveal, shown]);
  return (
    <InspectSplit
      layers={<WorkspaceLayers input={layers} model={tree} shown={shown} />}
    >
      <InspectPanel>
        <InspectSelection
          elementDetails={tree.head.elementDetails}
          onSelectHolder={model.onSelectHolder}
          sectionRef={selection}
          selection={model.selection}
        />
        <InspectFold count={model.props.count} name="props" title="Props">
          {model.props.body}
        </InspectFold>
        <InspectFold count={model.usage.count} name="usage" title="Usage">
          {model.usage.body}
        </InspectFold>
      </InspectPanel>
    </InspectSplit>
  );
}
