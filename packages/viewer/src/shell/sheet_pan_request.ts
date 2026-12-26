/**
 * The requests of the compact layout's sheet pan: which selection a request
 * waits for, the reads of an instance's or an element's box and of the
 * highlight labels after a page scroll, and whether a waiting request may
 * place the canvas.
 */

import type { Box } from "@mokly/frame";

import type { CanvasSelected } from "./canvas_selection.js";
import { ElementBoxModelReader } from "./element_box_model.js";
import type { BoxReading, FrameBoxReader } from "./frame_box_reader.js";
import { SupersededFrameGeometry } from "./frame_geometry.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";
import { InstanceBoxModelReader } from "./instance_box_model.js";

/** A selection whose marks the canvas places above the panel sheet. */
export interface SheetPanRequest {
  /** The selection that the request waits for. */
  target: CanvasSelected;
  /**
   * The scroll of the frame's page to the instance or the element, which the
   * pan waits for.
   */
  scroll?: { done: Promise<unknown>; session: ShellFrameSession } | undefined;
}

/** A request that waits, by its number among the requests. */
export interface PendingSheetPan {
  id: number;
  request: SheetPanRequest;
  /**
   * Whether the page scroll ended and the highlight labels show their places
   * after it, with the box that a read after it gave.
   */
  scrolled: { box: Box | undefined } | undefined;
}

/** A read of an instance's box that has started, and its end. */
export interface BoxRead {
  box: Promise<Box | undefined>;
  stop(): void;
}

/** A selection that the canvas draws with a box: an instance or an element. */
export type BoxTarget = Extract<
  CanvasSelected,
  { kind: "instance" | "element" }
>;

/**
 * The reader of a target's box: the same reader that the selection draws
 * from, the chosen copy of an instance or an element.
 */
function boxReader(
  registry: ShellFrameRegistry,
  session: ShellFrameSession,
  target: BoxTarget,
): {
  reader: FrameBoxReader<unknown>;
  read(): BoxReading | undefined;
  select(): void;
} {
  if (target.kind === "instance") {
    const reader = new InstanceBoxModelReader(registry);
    const { copy, key } = target;
    return {
      reader,
      read: () => reader.read(session, key, copy),
      select: () => reader.select(session, key, copy),
    };
  }
  const reader = new ElementBoxModelReader(registry);
  const { element } = target;
  return {
    reader,
    read: () => reader.read(session, element),
    select: () => reader.select(session, element),
  };
}

/**
 * The box of an instance, with its chosen copy, or of an element, in a read
 * that starts now, such as after a page scroll: the same read that the
 * selection draws from. `stop` ends a read that has not given a box yet.
 */
export function readBox(
  registry: ShellFrameRegistry,
  session: ShellFrameSession,
  target: BoxTarget,
): BoxRead {
  const { reader, read, select } = boxReader(registry, session, target);
  let stop = () => {};
  const box = new Promise<Box | undefined>((resolve) => {
    const unsubscribe = reader.subscribe(() => {
      const reading = read();
      if (!reading) return;
      stop();
      resolve(reading.box);
    });
    const disconnect = reader.connect();
    stop = () => {
      unsubscribe();
      disconnect();
    };
    select();
  });
  return { box, stop: () => stop() };
}

/**
 * How long a pan waits for the places of the highlight labels, because a page
 * that changes in every frame can start each read of them again.
 */
export const LABELS_READ_LIMIT = 500;

/**
 * Wait until the highlight labels of a frame stand where a page scroll left
 * them: a read of their places that starts now, which the label layer draws
 * from. It ends at once while nothing asks for the frame's labels. A read
 * that new usage of the frame supersedes starts again. A read that fails ends
 * it, and so does `LABELS_READ_LIMIT`, so no pan waits for good.
 */
export async function labelsRead(
  registry: ShellFrameRegistry,
  session: ShellFrameSession,
): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let ended = false;
  const limit = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, LABELS_READ_LIMIT);
  });
  const read = (): Promise<void> =>
    registry.geometry
      .refresh([session])
      .catch((error: unknown) =>
        !ended && error instanceof SupersededFrameGeometry ? read() : undefined,
      );
  await Promise.race([read(), limit]);
  ended = true;
  clearTimeout(timer);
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

/**
 * Whether the selection is the one that a request waits for. An instance
 * that a route names can select on a later frame than the route named, so
 * without a page scroll in one frame, an instance matches on any frame.
 */
function targeted(
  selected: CanvasSelected | undefined,
  target: CanvasSelected,
  anyFrame: boolean,
): boolean {
  return (
    selected?.kind === target.kind &&
    (selected.frame === target.frame ||
      (anyFrame && target.kind === "instance")) &&
    (selected.kind !== "instance" ||
      (target.kind === "instance" && selected.key === target.key)) &&
    (selected.kind !== "element" ||
      (target.kind === "element" && selected.element === target.element))
  );
}

/**
 * Whether a waiting request may place the canvas: the selection is its
 * target, and after a page scroll, the highlight labels are read again and
 * the drawn box is the box that a read after the scroll gave, so the marks
 * stand where the scroll left them.
 */
export function sheetPanReady(
  pending: PendingSheetPan,
  selected: CanvasSelected | undefined,
  box: Box | undefined,
): boolean {
  if (!targeted(selected, pending.request.target, !pending.request.scroll))
    return false;
  if (!pending.request.scroll) return true;
  const scrolled = pending.scrolled;
  return (
    scrolled !== undefined &&
    (scrolled.box === undefined || sameBox(scrolled.box, box))
  );
}
