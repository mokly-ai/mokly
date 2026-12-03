import type { ReactNode } from "react";

import type { AuthoringRuntime, RenderSession } from "../authoring/runtime.js";
import type { MarkerDraft } from "../generated/sidecar/MarkerDraft.js";

function outputComments(id: string) {
  return [
    `mokly-output:start id="${id}"`,
    `mokly-output:end id="${id}"`,
  ] as const;
}

/** The core uses this private placement to attach the root without owning providers. */
export function componentOutput(
  runtime: AuthoringRuntime,
  session: RenderSession,
  node: ReactNode,
): ReactNode {
  function Output() {
    const id = session.nextRegion();
    const [start, end] = session.boundaries(...outputComments(id));
    return runtime.react.createElement(
      runtime.react.Fragment,
      null,
      start,
      node,
      end,
    );
  }
  return runtime.react.createElement(Output);
}

export function ensureComponentOutput(
  session: RenderSession,
  result: { html: string; markers: MarkerDraft[] },
): void {
  if (result.markers.some(({ payload }) => payload.kind === "output")) return;
  const used = new Set(result.markers.map(({ id }) => id));
  let id = session.nextRegion();
  while (used.has(id)) id = session.nextRegion();
  const [start, end] = outputComments(id);
  result.html = `<!--${start}--><!--${end}-->${result.html}`;
  result.markers.unshift({ id, payload: { kind: "output" } });
}
