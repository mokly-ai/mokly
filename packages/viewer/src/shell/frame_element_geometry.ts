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
    if (previous.kind === "unavailable" && previous.reason === "map") return;
    const state = await elements.prepare(session);
    if (!current() || state.kind !== "ready") return;
    const numbers = new Set<number>();
    for (const demand of this.targets.values())
      for (const number of demand().get(session) ?? [])
        if (state.map.rows[number]) numbers.add(number);
    if (!numbers.size) return [];
    return elements.inspect(session, "element", () =>
      state.mounted.listElementBoundaries([...numbers]),
    );
  }
}
