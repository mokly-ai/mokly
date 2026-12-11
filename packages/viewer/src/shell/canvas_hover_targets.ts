/**
 * The target of a canvas's hover outline at the newest `hover` event, by the
 * rule of `canvas_hover.ts`, found again only when what it reads changes:
 * the hover's frame, key, and element, the frame's usage and element state,
 * an inspection's claim, a host's element pick, the selection, the shown
 * tab, and the layout. The frame's usage is read once for each change of the
 * session, because the guard of `frame_instances.ts` checks the whole usage,
 * and the pointer's moves over one target find the same target. A Layers row
 * under the pointer gives its target by the row rule of `canvas_hover.ts`,
 * from the same evidence of its frame.
 */

import type { CatalogueUsage } from "@mokly/model";

import {
  canvasHoverTarget,
  rowHoverTarget,
  type CanvasHoverTarget,
} from "./canvas_hover.js";
import type { HoverEvidence } from "./canvas_hover_box.js";
import type { CanvasMode } from "./canvas_modes.js";
import type { CanvasSelected } from "./canvas_selection.js";
import { sessionFrame } from "./canvas_selection_frames.js";
import {
  listedElements,
  type ListedElements,
} from "./frame_element_details.js";
import type { FrameElementState } from "./frame_element_session.js";
import { readyFrameUsage } from "./frame_instances.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";

/** What the outline reads of the canvas. */
export interface CanvasHoverInputs {
  /** The mounted session of each canvas frame, by the frame's key. */
  sessions: ReadonlyMap<string, ShellFrameSession>;
  selected: CanvasSelected | undefined;
  /** The canvas mode of the shown tab. */
  mode: CanvasMode;
  /** Whether the canvas has the wide layout. */
  wide: boolean;
  /** The title of each component, by its path. */
  titles: ReadonlyMap<string, string>;
  /**
   * What a press of the Layers row under the pointer selects, while the
   * pointer rests on a component row or an element row.
   */
  row?: CanvasHoverTarget | undefined;
}

/** A frame's `hover` event, with its session and the usage revision at it. */
export type CanvasHover = HoverEvidence["hover"] & {
  session: ShellFrameSession;
};

/** The usage and the listed layers of a session, which each hover reads. */
export interface HoverFrameEvidence {
  session: ShellFrameSession;
  usage: CatalogueUsage;
  status: ShellFrameSession["status"];
  revision: number;
  state: FrameElementState;
  ready: Extract<CatalogueUsage, { status: "ready" }> | undefined;
  listed: ListedElements | undefined;
}

/** A target that the outline measures, with the hover and the evidence. */
export interface FoundHoverTarget {
  hover: CanvasHover;
  target: CanvasHoverTarget;
  evidence: HoverFrameEvidence;
}

/** Find the target of one canvas's hover outline. */
export class CanvasHoverTargets {
  private evidence: HoverFrameEvidence | undefined;
  /** The last target found, and the values that it was found from. */
  private found:
    | { from: readonly unknown[]; target: FoundHoverTarget | undefined }
    | undefined;

  constructor(private readonly registry: ShellFrameRegistry) {}

  /** The target at `hover` on a canvas, if the outline shows one. */
  find(
    hover: CanvasHover,
    inputs: CanvasHoverInputs,
  ): FoundHoverTarget | undefined {
    const { registry } = this;
    const { session } = hover;
    const frame = sessionFrame(inputs.sessions, session);
    if (
      frame === undefined ||
      session.controller.signal.aborted ||
      !registry.values().includes(session)
    )
      return undefined;
    const evidence = this.evidenceOf(session);
    const claim = registry.inspection.getSnapshot().active?.kind;
    const pick = registry.elements.picksElements(session);
    const { mode, selected, wide } = inputs;
    const from: readonly unknown[] = [
      frame,
      hover.key,
      hover.element,
      evidence,
      claim,
      pick,
      mode,
      selected,
      wide,
    ];
    // The pointer's moves over one target find the same target, with the
    // newest event's boxes.
    const found = this.found;
    if (found?.from.every((value, index) => value === from[index]))
      return found.target && { ...found.target, hover };
    const target =
      evidence.ready &&
      canvasHoverTarget({
        frame,
        key: hover.key,
        element: hover.element,
        selected,
        layers: evidence.listed?.layers,
        ranges: evidence.ready.ranges,
        mode,
        wide,
        claim,
        elementPick: pick,
      });
    const next = target ? { hover, target, evidence } : undefined;
    this.found = { from, target: next };
    return next;
  }

  /**
   * The target of the Layers row under the pointer, if the outline shows
   * one. A row is no event of its frame, so its hover names no key, and the
   * measurement of an instance reads the frame's boundary list.
   */
  findRow(
    row: CanvasHoverTarget,
    inputs: CanvasHoverInputs,
  ): FoundHoverTarget | undefined {
    const session = inputs.sessions.get(row.frame);
    if (
      !session ||
      session.controller.signal.aborted ||
      !this.registry.values().includes(session)
    )
      return undefined;
    const evidence = this.evidenceOf(session);
    const target =
      evidence.ready &&
      rowHoverTarget({
        row,
        selected: inputs.selected,
        layers: evidence.listed?.layers,
        mode: inputs.mode,
        wide: inputs.wide,
        claim: this.registry.inspection.getSnapshot().active?.kind,
      });
    if (!target) return undefined;
    const hover: CanvasHover = {
      type: "hover",
      key: null,
      boxes: [],
      revision: session.usageRevision,
      session,
    };
    return { hover, target, evidence };
  }

  /** The usage and the listed layers of a session, read once for each change. */
  private evidenceOf(session: ShellFrameSession): HoverFrameEvidence {
    const state = this.registry.elements.getState(session);
    const kept = this.evidence;
    if (
      kept?.session === session &&
      kept.usage === session.usage &&
      kept.status === session.status &&
      kept.revision === session.usageRevision &&
      kept.state === state
    )
      return kept;
    const ready = readyFrameUsage(session);
    this.evidence = {
      session,
      usage: session.usage,
      status: session.status,
      revision: session.usageRevision,
      state,
      ready,
      listed: listedElements(ready, state),
    };
    return this.evidence;
  }
}

/** Whether two found targets name the same target on the same evidence. */
export function sameFoundTarget(
  left: FoundHoverTarget,
  right: FoundHoverTarget,
): boolean {
  const [one, other] = [left.target, right.target];
  return (
    left.hover.session === right.hover.session &&
    left.evidence === right.evidence &&
    (one.kind === "instance"
      ? other.kind === "instance" &&
        one.key === other.key &&
        one.copy === other.copy
      : other.kind === "element" && one.element === other.element)
  );
}
