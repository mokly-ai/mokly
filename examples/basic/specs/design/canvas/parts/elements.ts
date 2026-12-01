import type { CanvasDestination } from "./destinations.js";
import type {
  CanvasInstance,
  SelectionFrame,
  SketchMeasure,
} from "./instances.js";

/**
 * One step of a selected element's path, or one of its children: an element
 * by its tag and first class, or a nested component's instance, whose top
 * element the child is. A step opens the artboard that shows it selected, or
 * is a picture of itself where no artboard shows that.
 */
export interface ElementStep {
  kind: "element" | "instance";
  name: string;
  to?: CanvasDestination | undefined;
}

/**
 * The owner of an element: the innermost component instance that holds it,
 * or the screen itself for an element outside every component.
 */
export type ElementOwner =
  | { kind: "instance"; instance: CanvasInstance }
  | { kind: "screen"; title: string };

/**
 * Where Inspect finds an element in the source: the element's own line in an
 * HTML template; for an element that a React render made, the line where its
 * owning instance is used; and for a React screen's own element, the
 * screen's source file.
 */
export type ElementSource =
  | { kind: "template"; path: string; line: number }
  | { kind: "invocation"; path: string; line: number }
  | { kind: "screen"; path: string };

/**
 * One element of a depicted view, as its element map names it, with its
 * measurements on the frame where the reader selects it: its tag, its
 * authored `id` and classes, its owner, its path from the owner's top element
 * down to its parent, its children, its source, and the artboard that shows
 * it selected.
 */
export interface CanvasElement extends SketchMeasure {
  tag: string;
  /** The authored `id` attribute, if any. */
  idAttribute?: string | undefined;
  /** The authored classes, in their order. */
  classes: readonly string[];
  owner: ElementOwner;
  frame: SelectionFrame;
  path: readonly ElementStep[];
  children: readonly ElementStep[];
  source: ElementSource;
  page: CanvasDestination;
}

/** No border or padding on any side. */
export const NO_SIDES = { top: 0, right: 0, bottom: 0, left: 0 } as const;

/**
 * An element's name as the canvas, the path, and the pill show it: its tag
 * and its first class, such as `div.example-toolbar-actions`.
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
