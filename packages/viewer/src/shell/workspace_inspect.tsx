/**
 * Inspect for a screen's or a component's workspace, in the section order of
 * the inspector design: Selection, and the folded Props, Usage and
 * Components; a composed component names the last Nested components, and a
 * leaf has none. A removed screen's previous version has no current
 * bindings, props or usage, so it has no Inspect; a removed variant of a set
 * keeps its saved props and its own lists. A request to show the selection
 * scrolls Inspect to its Selection section, and only Inspect: the shell
 * around it and the host's page stay in place. A request that arrives while
 * another tab shows, such as a frame chosen in the Browse tab's Variants,
 * waits until Inspect shows, so the shown tab keeps its place. While the
 * element details of the frame that Inspect lists load, Selection says so
 * below its head.
 */

import { useEffect, useRef, type ReactNode } from "react";

import { InspectFold, InspectPanel } from "@mokly/ui/inspect-panel";
import {
  InspectSelection,
  type InspectSelectionState,
} from "@mokly/ui/inspect-selection";

import type { CanvasFramePlan } from "./canvas_frames.js";
import { useElementDetailsLoading } from "./element_details_loading.js";
import { scrollToStartWithin } from "./scroll_within.js";
import type { WorkspaceData } from "./workspace_data.js";

/** A folded section's content and its count, where one is known. */
export interface InspectFoldModel {
  body: ReactNode;
  count?: number | undefined;
}

/** What the workspace's Inspect shows. */
export interface WorkspaceInspectModel {
  /** The Components section, or none for a leaf component. */
  components?: (InspectFoldModel & { title: string }) | undefined;
  /**
   * The frame that Inspect lists: the frame that holds the selection, else
   * the first frame that the canvas draws.
   */
  frame: CanvasFramePlan | undefined;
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
  const { reveal, shown } = model;
  const loading = useElementDetailsLoading(model.frame);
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
    <InspectPanel>
      <InspectSelection
        elementDetailsLoading={loading}
        sectionRef={selection}
        selection={model.selection}
      />
      <InspectFold count={model.props.count} name="props" title="Props">
        {model.props.body}
      </InspectFold>
      <InspectFold count={model.usage.count} name="usage" title="Usage">
        {model.usage.body}
      </InspectFold>
      {model.components ? (
        <InspectFold
          count={model.components.count}
          name="components"
          title={model.components.title}
        >
          {model.components.body}
        </InspectFold>
      ) : null}
    </InspectPanel>
  );
}
