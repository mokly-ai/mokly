/**
 * The boxes of a frame's elements for every marker and highlight of the
 * frame, with an error for each element that the frame cannot measure. A
 * frame rejects a whole list with `limit` when one element, or the list, has
 * too many boxes. The reader then splits the list, so that the error reaches
 * only the elements that cause it.
 */

import type { ElementBoundary } from "@mokly/frame";

import type { ShellGeometryResult } from "./frame_geometry.js";
import type { ShellFrameSession } from "./frame_registry.js";

/** An element that the frame rejected in a list of its own. */
interface FailedElement {
  element: number;
  error: unknown;
}

export type ElementMeasurement = ElementBoundary | FailedElement;

/** The most elements that one boundary list can name. */
const LIST_LIMIT = 1024;

interface ElementRead {
  session: ShellFrameSession;
  elements: readonly number[];
  /** Whether a consumer still needs the answer. */
  held(): boolean;
  list(elements: readonly number[]): Promise<readonly ElementBoundary[]>;
}

function isLimit(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "limit"
  );
}

export class FrameElementReads {
  /** The elements over the limit that a split found, for one usage revision. */
  private readonly found = new WeakMap<
    ShellFrameSession,
    { revision: number; elements: Set<number> }
  >();

  /**
   * Measure the elements in one list, and each element that an earlier split
   * found over the limit in a list of its own. The lists go one after the
   * other, so a read holds one request of the frame at a time. The result is
   * undefined once no consumer needs it.
   */
  async read({
    session,
    elements,
    held,
    list,
  }: ElementRead): Promise<readonly ElementMeasurement[] | undefined> {
    const over = this.overLimit(session);
    const shared = elements.filter((element) => !over.has(element));
    const lists: { elements: readonly number[]; split: boolean }[] = [];
    for (let start = 0; start < shared.length; start += LIST_LIMIT)
      lists.push({
        elements: shared.slice(start, start + LIST_LIMIT),
        split: false,
      });
    for (const element of elements)
      if (over.has(element)) lists.push({ elements: [element], split: false });

    const measured: ElementMeasurement[] = [];
    for (let next = lists.shift(); next; next = lists.shift()) {
      if (!held()) return undefined;
      const [first, ...others] = next.elements;
      try {
        measured.push(...(await list(next.elements)));
      } catch (error) {
        if (first === undefined || !isLimit(error)) throw error;
        if (others.length) {
          const half = Math.ceil(next.elements.length / 2);
          lists.unshift(
            { elements: next.elements.slice(0, half), split: true },
            { elements: next.elements.slice(half), split: true },
          );
          continue;
        }
        if (next.split) {
          // A frame with too many pending requests rejects with `limit` too.
          // It then rejects this empty list, whose error ends the read.
          await list([]);
          over.add(first);
        }
        measured.push({ element: first, error });
      }
    }
    return measured;
  }

  private overLimit(session: ShellFrameSession): Set<number> {
    const { usageRevision: revision } = session;
    let found = this.found.get(session);
    if (found?.revision !== revision) {
      found = { revision, elements: new Set() };
      this.found.set(session, found);
    }
    return found.elements;
  }
}

/** The error of a result for a consumer of these elements, if it has one. */
export function elementFailure(
  result: ShellGeometryResult<ElementMeasurement> | undefined,
  elements: ReadonlySet<number>,
): { error: unknown } | undefined {
  if (result?.kind === "error") return result;
  if (result?.kind !== "ready") return undefined;
  return result.boundaries.find(
    (measured): measured is FailedElement =>
      "error" in measured && elements.has(measured.element),
  );
}

/** The boxes that a result gives for these elements. */
export function elementBoundaries(
  result: ShellGeometryResult<ElementMeasurement> | undefined,
  elements: ReadonlySet<number>,
): readonly ElementBoundary[] {
  if (result?.kind !== "ready") return [];
  return result.boundaries.filter(
    (measured): measured is ElementBoundary =>
      "boxes" in measured && elements.has(measured.element),
  );
}
