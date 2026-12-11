import type { ElementBoundary } from "@mokly/frame";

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
    const { elements } = this.ownerRegistry;
    const previous = elements.getState(session);
    // A failed list waits for the frame's next `layers` event.
    if (previous.kind === "unavailable" && previous.reason === "list") return;
    const state = await elements.prepare(session);
    if (!current() || state.kind !== "ready") return;
    const listed = new Set<number>();
    for (const demand of this.targets.values())
      for (const element of demand().get(session) ?? [])
        if (state.layers.positions.has(element)) listed.add(element);
    if (!listed.size) return [];
    return elements.inspect(session, () =>
      state.mounted.listElementBoundaries([...listed]),
    );
  }
}
