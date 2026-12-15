/**
 * The head of the Layers tree: the label `Layers` with the label of the
 * frame that the tree lists, then the usage line, and while the usage is
 * ready, the line that says that the frame's element details load or that
 * the frame has none. The waiting line and the loading line are polite
 * statuses.
 */

import type { ReactNode, Ref } from "react";

import { count } from "../count/count.js";
import { ELEMENT_DETAILS_LINES } from "../element-details/element-details.js";

import {
  usageListsRows,
  type LayersTreeHead,
  type LayersUsageLine,
} from "./layers-records.js";

/** The words of the usage line. */
function usageText(usage: LayersUsageLine): string {
  switch (usage.kind) {
    case "waiting":
      return "Waiting for the component preview.";
    case "unavailable":
      return "Component inspection is unavailable for this view.";
    case "empty":
      return "No registered components are used in this view.";
    case "count":
      return `${count(usage.instances, "instance")} · ${count(usage.components, "component")}`;
  }
}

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
  frame,
  head,
  headRef,
}: {
  frame: ReactNode;
  head: LayersTreeHead;
  /** Receives the head, whose height bounds the separator. */
  headRef?: Ref<HTMLDivElement> | undefined;
}) {
  const { elementDetails, usage } = head;
  const details = usageListsRows(usage) ? elementDetails : undefined;
  return (
    <div className="mbk-layers-head mbk-reset" ref={headRef}>
      <h3 className="mbk-layers-title mbk-reset">
        Layers <span className="mbk-layers-frame mbk-reset">{frame}</span>
      </h3>
      <HeadLine status={usage.kind === "waiting"}>{usageText(usage)}</HeadLine>
      {details === undefined ? null : (
        <HeadLine status={details === "loading"}>
          {ELEMENT_DETAILS_LINES[details]}
        </HeadLine>
      )}
    </div>
  );
}
