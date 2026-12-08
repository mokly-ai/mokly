/**
 * The selected instance's box on its frame and its box model. The reader
 * measures the box model through the frame adapter's `boxModel`, again after
 * each `geometry` event, and fences each result to the session revision that
 * asked for it, with the core of `frame_box_reader.ts`. An instance without
 * a box model, or a frame whose adapter has none, takes the smallest
 * rectangle that holds its boxes instead. An instance with more than one
 * copy reads no box model, because the frame measures the box model of a
 * whole key, and takes the smallest rectangle that holds the boxes of the
 * chosen copy's range.
 */

import type { Box, InstanceBoxModel } from "@mokly/frame";

import { FrameBoxReader } from "./frame_box_reader.js";
import { frameHasInstance, readyFrameRanges } from "./frame_instances.js";
import type { ShellFrameSession } from "./frame_registry.js";
import {
  boundaryBox,
  instanceBoxSizes,
  type InstanceBoxSizes,
} from "./instance_box_sizes.js";
import { copiesOf, keptCopy } from "./instance_copies.js";

/**
 * The box of a selected instance or element, as the frame's
 * `elementBoxModel` also gives an element an `InstanceBoxModel`.
 */
export interface InstanceBoxReading {
  /**
   * The border box, or without a box model the smallest rectangle that holds
   * the target's boxes, in the frame's CSS pixels.
   */
  box: Box;
  /** The box model, when the frame measured one. */
  model?: InstanceBoxModel;
  /** The rounded sizes of the box model. */
  sizes?: InstanceBoxSizes;
}

/** An instance to measure: its key, and its chosen copy. */
interface InstanceTarget {
  key: string;
  copy: string | undefined;
}

/** Serialize the measurements of a selected instance with its chosen copy. */
export class InstanceBoxModelReader extends FrameBoxReader<InstanceTarget> {
  /** Measure the instance `key` on a session, with its chosen copy. */
  select(
    session: ShellFrameSession | undefined,
    key: string | undefined,
    copy?: string,
  ): void {
    this.selectTarget(session, key === undefined ? undefined : { key, copy });
  }

  read(
    session: ShellFrameSession | undefined,
    key: string | undefined,
    copy?: string,
  ): InstanceBoxReading | undefined {
    return this.readTarget(
      session,
      key === undefined ? undefined : { key, copy },
    );
  }

  protected sameTarget(left: InstanceTarget, right: InstanceTarget): boolean {
    return left.key === right.key && left.copy === right.copy;
  }

  protected async measureTarget(
    session: ShellFrameSession,
    mounted: NonNullable<ShellFrameSession["mounted"]>,
    { copy, key }: InstanceTarget,
    apply: (reading: InstanceBoxReading | undefined) => void,
  ): Promise<void> {
    if (!frameHasInstance(session, key)) return;
    const copies = copiesOf(readyFrameRanges(session), key);
    const chosen = copies.length > 1 ? keptCopy(copies, copy) : undefined;
    const model =
      chosen === undefined
        ? await this.registry.elements.inspect(
            session,
            "instance",
            () => mounted.boxModel?.(key) ?? Promise.resolve(null),
          )
        : null;
    if (model) {
      apply({ box: model.box, model, sizes: instanceBoxSizes(model) });
      return;
    }
    const boundaries = await this.registry.elements.inspect(
      session,
      "instance",
      () => mounted.listInstanceBoundaries(),
    );
    const box = boundaryBox(boundaries, key, chosen);
    apply(box ? { box } : undefined);
  }
}
