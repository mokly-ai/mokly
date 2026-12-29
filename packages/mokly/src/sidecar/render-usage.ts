import type { RenderSession } from "../authoring/runtime.js";
import { inputScope } from "../authoring/usage.js";
import type { InstanceDraft } from "../generated/sidecar/InstanceDraft.js";
import type { MarkerDraft } from "../generated/sidecar/MarkerDraft.js";

export function renderedUsage(
  session: RenderSession,
  markers: readonly MarkerDraft[],
) {
  const kept = new Set(markers.map(({ id }) => id));
  const instances = session.instances.filter(({ regionId }) =>
    kept.has(regionId),
  );
  const slots = session.slots
    .filter(({ instanceRegionId }) => kept.has(instanceRegionId))
    .map((slot) => ({
      ...slot,
      regionIds: slot.regionIds.filter((id) => kept.has(id)),
    }));

  warnDisplaced(session, instances);
  compactOrders(instances);
  return { instances, slots };
}

/**
 * A displaced use warns only when a use that holds its id is in the output, so
 * a nested render whose markup the author drops gives no warning.
 */
function warnDisplaced(
  { displaced }: RenderSession,
  instances: InstanceDraft[],
): void {
  if (!displaced.size) return;
  const shown = new Set(instances);
  for (const instance of instances)
    if (displaced.get(instance)?.drafts.some((draft) => shown.has(draft)))
      instance.numbered = true;
}

function compactOrders(instances: InstanceDraft[]): void {
  const scopes = new Map<string, InstanceDraft[]>();
  for (const instance of instances) {
    const key = JSON.stringify(inputScope(instance.owner, instance.slotKey));
    const scope = scopes.get(key);
    if (scope) scope.push(instance);
    else scopes.set(key, [instance]);
  }
  for (const scope of scopes.values()) {
    let previous: number | undefined;
    let order = -1;
    for (const instance of scope.sort(
      (left, right) => left.order - right.order,
    )) {
      if (instance.order !== previous) {
        previous = instance.order;
        order++;
      }
      instance.order = order;
    }
  }
}
