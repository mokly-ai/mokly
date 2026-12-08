/**
 * The requests of the compact layout's sheet pan: which selection a request
 * waits for, the read of an instance's box after a page scroll, and whether
 * a waiting request may place the canvas.
 */

import type { Box } from "@mokly/frame";

import type { CanvasSelected } from "./canvas_selection.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";
import { InstanceBoxModelReader } from "./instance_box_model.js";

/**
 * The selection that a request waits for: a canvas selection, or the frame
 * that a choice of another variant selects, which is any selected frame but
 * the one that stood selected when the reader chose.
 */
export type SheetPanTarget =
  CanvasSelected | { kind: "new-frame"; leaving: string | undefined };

/** A selection whose marks the canvas places above the panel sheet. */
export interface SheetPanRequest {
  target: SheetPanTarget;
  /** The scroll of the frame's page to the instance, which the pan waits for. */
  scroll?: { done: Promise<unknown>; session: ShellFrameSession } | undefined;
}

/** A request that waits, by its number among the requests. */
export interface PendingSheetPan {
  id: number;
  request: SheetPanRequest;
  /** Whether the page scroll ended, with the box that a read after it gave. */
  scrolled: { box: Box | undefined } | undefined;
}

/** A read of an instance's box that has started, and its end. */
export interface BoxRead {
  box: Promise<Box | undefined>;
  stop(): void;
}

/**
 * The instance's box in a read that starts now, such as after a page
 * scroll: the same read that the selection draws from. `stop` ends a read
 * that has not given a box yet.
 */
export function readBox(
  registry: ShellFrameRegistry,
  session: ShellFrameSession,
  key: string,
): BoxRead {
  const reader = new InstanceBoxModelReader(registry);
  let stop = () => {};
  const box = new Promise<Box | undefined>((resolve) => {
    const unsubscribe = reader.subscribe(() => {
      const reading = reader.read(session, key);
      if (!reading) return;
      stop();
      resolve(reading.box);
    });
    const disconnect = reader.connect();
    stop = () => {
      unsubscribe();
      disconnect();
    };
    reader.select(session, key);
  });
  return { box, stop: () => stop() };
}

function sameBox(first: Box, second: Box | undefined): boolean {
  return (
    second !== undefined &&
    first.x === second.x &&
    first.y === second.y &&
    first.width === second.width &&
    first.height === second.height
  );
}

/** Whether the selection is the one that a request waits for. */
function targeted(
  selected: CanvasSelected | undefined,
  target: SheetPanTarget,
): boolean {
  if (target.kind === "new-frame")
    return selected?.kind === "frame" && selected.frame !== target.leaving;
  return (
    selected?.kind === target.kind &&
    selected.frame === target.frame &&
    (selected.kind !== "instance" ||
      (target.kind === "instance" && selected.key === target.key)) &&
    (selected.kind !== "element" ||
      (target.kind === "element" && selected.element === target.element))
  );
}

/**
 * Whether a waiting request may place the canvas: the selection is its
 * target, and after a page scroll, the drawn box is the box that a read
 * after the scroll gave, so the marks stand where the scroll left them.
 */
export function sheetPanReady(
  pending: PendingSheetPan,
  selected: CanvasSelected | undefined,
  box: Box | undefined,
): boolean {
  if (!targeted(selected, pending.request.target)) return false;
  if (!pending.request.scroll) return true;
  const scrolled = pending.scrolled;
  return (
    scrolled !== undefined &&
    (scrolled.box === undefined || sameBox(scrolled.box, box))
  );
}
