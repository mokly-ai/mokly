/**
 * The head of the Layers tree: the label `Layers` with the count of the
 * frames that the tree lists, then a line while the current frame's usage
 * waits or is unavailable, or else the line that says that the frame's
 * element details load or that the frame has none. The waiting line and the
 * loading line are polite statuses.
 */

import type { ReactNode, Ref } from "react";

import { ELEMENT_DETAILS_LINES } from "../element-details/element-details.js";

import type { LayersTreeHead, LayersUsageStatus } from "./layers-records.js";

/** The line of a frame that lists no layers. */
const USAGE_LINES: Readonly<Record<LayersUsageStatus, string>> = {
  unavailable: "Component inspection is unavailable for this view.",
  waiting: "Waiting for the component preview.",
};

function HeadLine({
  children,
  status = false,
}: {
  children: ReactNode;
  status?: boolean;
}) {
  return (
    <p
      className="mbk-layers-line mbk-reset"
      role={status ? "status" : undefined}
    >
      {children}
    </p>
  );
}

export function LayersHead({
  count,
  head: { elementDetails, usage },
  headRef,
}: {
  count: ReactNode;
  head: LayersTreeHead;
  /** Receives the head, whose height bounds the separator. */
  headRef?: Ref<HTMLDivElement> | undefined;
}) {
  return (
    <div className="mbk-layers-head mbk-reset" ref={headRef}>
      <h3 className="mbk-layers-title mbk-reset">
        Layers <span className="mbk-layers-count mbk-reset">{count}</span>
      </h3>
      {usage !== undefined ? (
        <HeadLine status={usage === "waiting"}>{USAGE_LINES[usage]}</HeadLine>
      ) : elementDetails !== undefined ? (
        <HeadLine status={elementDetails === "loading"}>
          {ELEMENT_DETAILS_LINES[elementDetails]}
        </HeadLine>
      ) : null}
    </div>
  );
}
