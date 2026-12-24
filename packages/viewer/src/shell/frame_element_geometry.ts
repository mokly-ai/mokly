import type { ElementBoundary } from "@mokly/frame";

import {
  requestListedElements,
  StaleElementList,
} from "./frame_element_descriptions.js";
import { nextFrameList } from "./frame_element_latest.js";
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

/** Coalesce the element targets of markers and highlights into one list per frame. */
export class ShellFrameElementGeometry extends FrameGeometryController<ElementBoundary> {
  private readonly targets = new Map<object, () => ElementGeometryDemand>();

  constructor(private readonly ownerRegistry: ShellFrameRegistry) {
    super(
      ownerRegistry,
      (root) =>
        new ShellFrameGeometry(root, (session, _mounted, current) =>
          this.measure(session, current),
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
    current: () => boolean,
  ): Promise<readonly ElementBoundary[] | undefined> {
    const registry = this.ownerRegistry;
    const { elements } = registry;
    const known = elements.getState(session);
    // A failed list waits for the frame's next `layers` event, and a list that
    // runs refreshes the frame once it settles.
    if (listFailed(known) || known.kind === "pending") return;
    const state = await elements.prepare(session);
    // So does a list that settled during the wait.
    if (!current() || state !== known || state.kind !== "ready") return;
    const listed = new Set<number>();
    for (const demand of this.targets.values())
      for (const element of demand().get(session) ?? [])
        if (state.layers.positions.has(element)) listed.add(element);
    if (!listed.size) return [];
    try {
      return await requestListedElements(registry, session, () =>
        state.mounted.listElementBoundaries([...listed]),
      );
    } catch (error) {
      if (!(error instanceof StaleElementList)) throw error;
      // The page removed a listed element, which is no measurement error.
      // The read waits for the frame's next list, whose refresh reads again.
      await nextFrameList(registry, session, state, current);
      return undefined;
    }
  }
}
