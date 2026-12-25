/**
 * Inspect for a screen's or a component's workspace, in the order of the
 * inspector design: the Layers tree at the top, and under its separator the
 * details, which scroll apart from it and hold Selection with its Detail and
 * Props tabs. Props of a selected frame is the edit form of the page or the
 * variant that the frame shows, and Props of a selected component its form in
 * place, or the list of its props where nothing edits them. A removed screen's previous version has no
 * current bindings or props, so it has no Inspect; a removed variant of a set
 * keeps its saved props. A request to show the selection scrolls the details
 * to their Selection section, and only the details: the tree, the shell
 * around it, and the host's page stay in place. A request that arrives while
 * the details hide waits until they show, and only the last one scrolls: so
 * does a frame chosen in the Browse tab's Variants, which keeps that tab in
 * place, and a tap on the canvas while a phone's panel sheet is closed. The
 * Layers model of the current frame gives the tree's head and Selection one
 * element-details line, so Selection says that element details load, or that
 * a selected instance's frame has none, below its head whenever the head
 * says so; it also gives a selected frame the count of its components.
 */

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { useHeldReveal } from "@mokly/ui/held-reveal";
import { InspectPanel } from "@mokly/ui/inspect-panel";
import {
  InspectSelection,
  type InspectSelectionState,
  type SelectionTab,
} from "@mokly/ui/inspect-selection";
import { InspectSplit } from "@mokly/ui/layers-tree";

import { scrollToStartWithin } from "./scroll_within.js";
import { useFramesLayers } from "./use_frames_layers.js";
import type { WorkspaceData } from "./workspace_data.js";
import {
  WorkspaceLayers,
  type WorkspaceLayersInput,
} from "./workspace_layers.js";

/** What the workspace's Inspect shows. */
export interface WorkspaceInspectModel {
  /** The Layers tree of the frames that the canvas shows. */
  layers: WorkspaceLayersInput;
  /** Select the holding component of a selected element, from its chip. */
  onSelectHolder?: (() => void) | undefined;
  /** The edit form of the entry that a selected frame shows, or of a selected component. */
  props: ReactNode;
  /** Counts the requests to scroll Inspect to Selection. */
  reveal: number;
  selection: InspectSelectionState;
  /** Whether Inspect is the panel's selected tab. */
  shown: boolean;
}

/**
 * Whether the workspace's entry has Inspect: every screen and component but
 * a removed screen's previous version, which has nothing to inspect.
 */
export function workspaceInspectable(data: WorkspaceData): boolean {
  return data.removed !== true || data.entry.kind === "component";
}

export function WorkspaceInspect({ model }: { model: WorkspaceInspectModel }) {
  const details = useRef<HTMLDivElement>(null);
  const section = useRef<HTMLElement>(null);
  const { layers, reveal, selection, shown } = model;
  const frames = useFramesLayers(layers.frames, layers.titles);
  const current = frames.model(layers.frame);
  // The chosen tab stays from one selection to the next.
  const [tab, setTab] = useState<SelectionTab>("detail");
  // The last request that the details took, which they serve once they show.
  const requested = useRef(0);
  const held = useHeldReveal(details);
  useLayoutEffect(() => {
    if (reveal <= requested.current) return;
    requested.current = reveal;
    held.request((scroller) => {
      if (section.current) scrollToStartWithin(scroller, section.current);
    });
  }, [held, reveal]);
  return (
    <InspectSplit
      detailsRef={details}
      layers={<WorkspaceLayers input={layers} layers={frames} shown={shown} />}
    >
      <InspectPanel>
        <InspectSelection
          elementDetails={current.head.elementDetails}
          onSelectHolder={model.onSelectHolder}
          onTab={setTab}
          props={model.props}
          sectionRef={section}
          selection={
            selection.kind === "frame"
              ? { ...selection, components: current.components }
              : selection
          }
          tab={tab}
        />
      </InspectPanel>
    </InspectSplit>
  );
}
