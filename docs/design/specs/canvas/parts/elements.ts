import type { CanvasDestination } from "./destinations.js";
import type {
  CanvasInstance,
  SelectionFrame,
  SketchMeasure,
} from "./instances.js";

/**
 * The owner of an element: the innermost component instance that holds it,
 * or the screen itself for an element outside every component.
 */
export type ElementOwner =
  | { kind: "instance"; instance: CanvasInstance }
  | { kind: "screen"; title: string };

/**
 * Where Inspect finds an element in the source: the line where its holding
 * component is used, for every element that a component holds, also slot
 * content and an element that an HTML template wrote; and the screen's source
 * file without a line for an element that belongs to the screen. No element
 * shows its own line.
 */
export type ElementSource =
  | { kind: "invocation"; path: string; line: number }
  | { kind: "screen"; path: string };

/**
 * One element of a depicted view, as its frame's layers name it, with its
 * measurements on the frame where the reader selects it: its tag, its
 * authored `id` and classes, its owner, its source, and the artboard that
 * shows it selected. The view's Layers tree holds its path and its children.
 */
export interface CanvasElement extends SketchMeasure {
  tag: string;
  /** The authored `id` attribute, if any. */
  idAttribute?: string | undefined;
  /** The authored classes, in their order. */
  classes: readonly string[];
  owner: ElementOwner;
  frame: SelectionFrame;
  source: ElementSource;
  page: CanvasDestination;
}

/** No border or padding on any side. */
export const NO_SIDES = { top: 0, right: 0, bottom: 0, left: 0 } as const;

/**
 * An element's name as the canvas, the Layers tree, and the pill show it:
 * its tag and its first class, such as `div.example-toolbar-actions`.
 */
export function elementName({
  classes,
  tag,
}: Pick<CanvasElement, "classes" | "tag">): string {
  const [first] = classes;
  return first === undefined ? tag : `${tag}.${first}`;
}

/** The name of an element's owner: its instance's component, or the screen. */
export function ownerName(owner: ElementOwner): string {
  return owner.kind === "instance" ? owner.instance.component : owner.title;
}
