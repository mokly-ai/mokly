import type { CatalogueUsage, ElementMapV1 } from "@mokly/model";

/** Check that ready frame usage names the same region at each position. */
export function elementMapMatchesUsage(
  map: ElementMapV1,
  usage: Extract<CatalogueUsage, { status: "ready" }>,
): boolean {
  return (
    map.regions.length === usage.ranges.length &&
    usage.ranges.every(({ id, target }, index) => {
      const region = map.regions[index];
      if (id !== `r-${index}` || region?.[0] !== target.kind) return false;
      const key =
        target.kind === "instance"
          ? target.instanceKey
          : target.kind === "slot"
            ? target.slotKey
            : null;
      return region[1] === key;
    })
  );
}
