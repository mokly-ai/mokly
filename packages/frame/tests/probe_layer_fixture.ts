import type { TestContext } from "node:test";

import type { ProbeRange } from "../src/probe/metadata.js";

import { runtimeFixture } from "./probe_runtime_fixture.js";

/** The own-text digests of "", "a", "foobar", and U+00A0 "a", from FNV-1a. */
export const digests = {
  empty: 2166136261,
  a: 3826002220,
  foobar: 3214735720,
  nbspA: 2080675962,
} as const;

/** The start marker of an instance region, or of a slot without a key. */
export const start = (region: number, key?: string) =>
  key
    ? `<!--mokly-instance:start id="r-${region}" instance="${key}"-->`
    : `<!--mokly-slot:start id="r-${region}"-->`;
export const end = (region: number, slot = false) =>
  `<!--mokly-${slot ? "slot" : "instance"}:end id="r-${region}"-->`;

/** A runtime over a body of `html`, with element inspection and `ranges`. */
export function layerFixture(
  t: TestContext,
  ranges: readonly ProbeRange[],
  html: string,
) {
  const fixture = runtimeFixture(
    t,
    undefined,
    { ranges, links: [] },
    undefined,
    true,
  );
  fixture.doc.body.innerHTML = html;
  const list = () => fixture.runtime.__listLayers();
  return {
    ...fixture,
    list,
    /** The session ids of the latest list, by the `id` attribute. */
    ids() {
      const byId: Record<string, number> = {};
      for (const [element, , , , , id] of list().layers)
        if (id) byId[id] = element;
      return byId;
    },
  };
}
