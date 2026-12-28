/**
 * The selected element's box on its frame and its box model, under the
 * [selected element](../../../../docs/protocol/mokly-viewer-element-selection.md#selected-element)
 * rule. The reader measures the border box and the box model through the
 * frame adapter's `elementBoxModel`, else takes the smallest rectangle that
 * holds the element's boxes from `listElementBoundaries`. It measures again
 * after each `geometry` event and after each list of the frame's layers, and
 * the core of `frame_box_reader.ts` fences each result to the session
 * revision that asked for it. A frame without listed layers, or layers
 * without the element, measures nothing.
 */

import { FrameBoxReader, type BoxReading } from "./frame_box_reader.js";
import { sessionListedElements } from "./frame_element_details.js";
import type { ShellFrameSession } from "./frame_registry.js";
import { elementBoundaryBox, instanceBoxSizes } from "./instance_box_sizes.js";

/** Serialize the measurements of a selected element. */
export class ElementBoxModelReader extends FrameBoxReader<number> {
  /** Measure the element with the session id `element` on a session. */
  select(
    session: ShellFrameSession | undefined,
    element: number | undefined,
  ): void {
    this.selectTarget(session, element);
  }

  read(
    session: ShellFrameSession | undefined,
    element: number | undefined,
  ): BoxReading | undefined {
    return this.readTarget(session, element);
  }

  protected sameTarget(left: number, right: number): boolean {
    return left === right;
  }

  protected override evidence(session: ShellFrameSession): unknown {
    return sessionListedElements(this.registry, session);
  }

  protected async measureTarget(
    session: ShellFrameSession,
    _mounted: NonNullable<ShellFrameSession["mounted"]>,
    element: number,
    apply: (reading: BoxReading | undefined) => void,
    ended: AbortSignal,
  ): Promise<void> {
    const listed = sessionListedElements(this.registry, session);
    if (!listed?.layers.positions.has(element)) return;
    const { mounted } = listed;
    const model = await this.registry.elements.inspect(
      session,
      () => mounted.elementBoxModel(element),
      { ended },
    );
    if (model) {
      apply({ box: model.box, model, sizes: instanceBoxSizes(model) });
      return;
    }
    const boundaries = await this.registry.elements.inspect(
      session,
      () => mounted.listElementBoundaries([element]),
      { ended },
    );
    const box = elementBoundaryBox(boundaries, element);
    apply(box ? { box } : undefined);
  }
}
