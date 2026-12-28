import {
  requestListedElements,
  StaleElementList,
} from "./frame_element_descriptions.js";
import { nextFrameList } from "./frame_element_latest.js";
import {
  FrameElementReads,
  type ElementMeasurement,
} from "./frame_element_reads.js";
import { listFailed } from "./frame_element_session.js";
import { ShellFrameGeometry } from "./frame_geometry.js";
import { FrameGeometryController } from "./frame_geometry_controller.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";

export type ElementGeometryDemand = ReadonlyMap<
  ShellFrameSession,
  ReadonlySet<number>
>;

/** Coalesce the element targets of markers and highlights into one read per frame. */
export class ShellFrameElementGeometry extends FrameGeometryController<ElementMeasurement> {
  private readonly reads = new FrameElementReads();
  private readonly targets = new Map<object, () => ElementGeometryDemand>();

  constructor(private readonly ownerRegistry: ShellFrameRegistry) {
    super(
      ownerRegistry,
      (root) =>
        new ShellFrameGeometry(root, (session, _mounted, held) =>
          this.measure(session, held),
        ),
    );
  }

  acquireElements(
    owner: object,
    root: HTMLElement,
    demand: () => ElementGeometryDemand,
  ): () => void {
    this.targets.set(owner, demand);
    const release = this.acquire(owner, root, () => [...demand().keys()]);
    return () => {
      this.targets.delete(owner);
      release();
    };
  }

  private async measure(
    session: ShellFrameSession,
    held: () => boolean,
  ): Promise<readonly ElementMeasurement[] | undefined> {
    const registry = this.ownerRegistry;
    const { elements } = registry;
    const state = elements.getState(session);
    if (state.kind !== "ready") {
      // The first list refreshes the frame once it settles. A failed list
      // waits for the frame's next `layers` event.
      if (!listFailed(state)) void elements.prepare(session);
      return;
    }
    const wanted = () => {
      const listed = new Set<number>();
      for (const demand of this.targets.values())
        for (const element of demand().get(session) ?? [])
          if (state.layers.positions.has(element)) listed.add(element);
      return listed;
    };
    try {
      return await this.reads.read({
        session,
        wanted,
        held,
        list: (elements) =>
          requestListedElements(
            registry,
            session,
            () => state.mounted.listElementBoundaries(elements),
            held,
          ),
      });
    } catch (error) {
      if (!(error instanceof StaleElementList)) throw error;
      // The page removed a listed element, which is no measurement error.
      // The read waits for the frame's next list, whose refresh reads again.
      await nextFrameList(registry, session, state, held);
      return undefined;
    }
  }
}
