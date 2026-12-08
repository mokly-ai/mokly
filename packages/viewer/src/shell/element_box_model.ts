/**
 * The selected element's box on its frame and its box model, under the
 * [selected element](../../../../docs/protocol/mokly-viewer-element-selection.md#selected-element)
 * rule. The reader measures the border box and the box model through the
 * frame adapter's `elementBoxModel`, else takes the smallest rectangle that
 * holds the element's boxes from `listElementBoundaries`. It measures again
 * after each `geometry` event and once the frame's checked map changes, and
 * the core of `frame_box_reader.ts` fences each result to the session
 * revision that asked for it. A frame without its checked map, or a map
 * without the element, measures nothing.
 */

import { FrameBoxReader } from "./frame_box_reader.js";
import { sessionCheckedElements } from "./frame_element_details.js";
import type { ShellFrameSession } from "./frame_registry.js";
import type { InstanceBoxReading } from "./instance_box_model.js";
import { instanceBoxSizes, smallestBox } from "./instance_box_sizes.js";

/** Serialize the measurements of a selected element. */
export class ElementBoxModelReader extends FrameBoxReader<number> {
  /** Measure the element numbered `element` on a session. */
  select(
    session: ShellFrameSession | undefined,
    element: number | undefined,
  ): void {
    this.selectTarget(session, element);
  }

  read(
    session: ShellFrameSession | undefined,
    element: number | undefined,
  ): InstanceBoxReading | undefined {
    return this.readTarget(session, element);
  }

  protected sameTarget(left: number, right: number): boolean {
    return left === right;
  }

  protected override evidence(session: ShellFrameSession): unknown {
    return sessionCheckedElements(this.registry, session);
  }

  protected async measureTarget(
    session: ShellFrameSession,
    _mounted: NonNullable<ShellFrameSession["mounted"]>,
    element: number,
    apply: (reading: InstanceBoxReading | undefined) => void,
  ): Promise<void> {
    const checked = sessionCheckedElements(this.registry, session);
    if (!checked?.map.rows[element]) return;
    const { mounted } = checked;
    const model = await this.registry.elements.inspect(session, "element", () =>
      mounted.elementBoxModel(element),
    );
    if (model) {
      apply({ box: model.box, model, sizes: instanceBoxSizes(model) });
      return;
    }
    const boundaries = await this.registry.elements.inspect(
      session,
      "element",
      () => mounted.listElementBoundaries([element]),
    );
    const box = smallestBox(
      boundaries.flatMap((boundary) =>
        boundary.element === element ? boundary.boxes : [],
      ),
    );
    apply(box ? { box } : undefined);
  }
}
