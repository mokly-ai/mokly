/**
 * The selected instance's box on its frame and its box model. The reader
 * measures the box model through the frame adapter's `boxModel`, again after
 * each `geometry` event, and fences each result to the session revision that
 * asked for it, with the core of `frame_box_reader.ts`. An instance without
 * a box model, or a frame whose adapter has none, takes the smallest
 * rectangle that holds its boxes instead. Those boxes come from the frame's
 * shared boundary list, so the selection outlines of one frame, its host
 * markers, and its highlight labels measure the page once for each change. An instance
 * with more than one copy reads no box model, because the frame measures the
 * box model of a whole key, and takes the smallest rectangle that holds the
 * boxes of the chosen copy's range.
 */

import { FrameBoxReader, type BoxReading } from "./frame_box_reader.js";
import { frameHasInstance, readyFrameRanges } from "./frame_instances.js";
import type { ShellFrameSession } from "./frame_registry.js";
import { boundaryBox, instanceBoxSizes } from "./instance_box_sizes.js";
import { copiesOf, keptCopy } from "./instance_copies.js";

/** An instance to measure: its key, and its chosen copy. */
interface InstanceTarget {
  key: string;
  copy: string | undefined;
}

/**
 * Whether the adapter applied the latest usage of a session. Before that, the
 * frame measures the usage that it replaced, or rejects a new instance.
 */
const appliedUsage = ({
  appliedUsageRevision: applied,
  usageRevision,
}: ShellFrameSession): boolean =>
  applied === undefined || applied === usageRevision;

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
  ): BoxReading | undefined {
    return this.readTarget(
      session,
      key === undefined ? undefined : { key, copy },
    );
  }

  protected sameTarget(left: InstanceTarget, right: InstanceTarget): boolean {
    return left.key === right.key && left.copy === right.copy;
  }

  protected override evidence(session: ShellFrameSession): unknown {
    return appliedUsage(session);
  }

  protected async measureTarget(
    session: ShellFrameSession,
    mounted: NonNullable<ShellFrameSession["mounted"]>,
    { copy, key }: InstanceTarget,
    apply: (reading: BoxReading | undefined) => void,
    ended: AbortSignal,
  ): Promise<void> {
    if (!appliedUsage(session) || !frameHasInstance(session, key)) return;
    const copies = copiesOf(readyFrameRanges(session), key);
    const chosen = copies.length > 1 ? keptCopy(copies, copy) : undefined;
    const model =
      chosen === undefined
        ? await this.registry.elements.inspect(
            session,
            () => mounted.boxModel?.(key) ?? Promise.resolve(null),
            { ended },
          )
        : null;
    if (model) {
      apply({ box: model.box, model, sizes: instanceBoxSizes(model) });
      return;
    }
    if (!appliedUsage(session)) return;
    const boundaries = await this.registry.geometry.lists.read(
      session,
      this.since,
      { ended },
    );
    const box = boundaryBox(boundaries, key, chosen);
    apply(box ? { box } : undefined);
  }
}
