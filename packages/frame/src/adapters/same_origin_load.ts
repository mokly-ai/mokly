/** Decide navigation ownership before considering inspection readiness. */

import { propertyOf } from "../dom_methods.js";
import type { PageNode } from "../page_types.js";

import { recordedFrameResource } from "./same_origin_access.js";
import {
  assignedFrameResource,
  sameFrameResource,
  type MountAuthentication,
} from "./same_origin_identity.js";

/** Reuse only accepted documents and never await a superseded assignment. */
export function initialFrameLoad(
  frame: HTMLIFrameElement,
  current: PageNode<Document> | null,
  expected: URL,
  authentication: MountAuthentication,
): "adopt" | "replace" | "wait" {
  const previous = authentication.previousResource;
  if (
    previous === undefined
      ? !assignedFrameResource(frame, expected)
      : !sameFrameResource(previous, expected)
  )
    return "replace";

  const accepted = authentication.authenticateAssignedDocument(
    current,
    expected,
  );
  if (accepted)
    return propertyOf(accepted, "readyState") === "complete" ? "adopt" : "wait";

  if (previous === undefined) {
    const url = current && propertyOf(current, "URL");
    if (!url || url === "about:blank" || recordedFrameResource(frame, url))
      return "wait";
  }

  return "replace";
}
