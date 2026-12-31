/** Pure classification for logical activations in same-origin frames. */

import { closestToTarget, isLink, pageDocument } from "../dom_methods.js";
import type { FrameEvent, FrameNavigation } from "../frame_adapter.js";
import { frameLinkActivation } from "../navigation/activation.js";
import { linkEvent } from "../navigation/external.js";
import {
  LOGICAL_LINK_ATTRIBUTE,
  LOGICAL_TARGET_ATTRIBUTE,
  logicalMarker,
  parseLogicalMarker,
} from "../navigation/logical.js";
import { parseBrowsingTarget } from "../navigation/target.js";

import type { AuthenticatedDocument } from "./same_origin_identity.js";

/** Input facts for one marked frame-link activation. */
export interface FrameActivationCandidate {
  altKey: boolean;
  button: number;
  ctrlKey: boolean;
  download: boolean;
  eventType: "auxclick" | "click";
  marker: string;
  metaKey: boolean;
  shiftKey: boolean;
  target: string | null;
}

/** Classify an activation without trusting a portable href. */
export function classifyFrameActivation(
  candidate: FrameActivationCandidate,
): FrameNavigation | undefined {
  const destination = parseLogicalMarker(candidate.marker);
  if (!destination || logicalMarker(destination) !== candidate.marker)
    return undefined;
  const activation = frameLinkActivation(
    { ...candidate, type: candidate.eventType },
    candidate.download,
  );
  if (!activation) return;
  const target = parseBrowsingTarget(candidate.target);
  if (target.kind === "invalid") return undefined;
  return {
    screenPath: destination.path,
    ...(destination.fragment === undefined
      ? {}
      : { fragment: destination.fragment }),
    target,
    activation,
  };
}

/** Read the served marker without using a portable href as a logical route. */
export function classifyLocalActivation(
  event: MouseEvent,
): FrameNavigation | undefined {
  const link = closestToTarget(event, `[${LOGICAL_LINK_ATTRIBUTE}]`);
  if (!link || !isLink(link)) return;
  return classifyFrameActivation({
    altKey: event.altKey,
    button: event.button,
    ctrlKey: event.ctrlKey,
    metaKey: event.metaKey,
    shiftKey: event.shiftKey,
    download: link.hasAttribute("download"),
    eventType: event.type === "click" ? "click" : "auxclick",
    marker: link.getAttribute(LOGICAL_LINK_ATTRIBUTE) ?? "",
    target: link.getAttribute(LOGICAL_TARGET_ATTRIBUTE),
  });
}

/**
 * Own navigation and external links before the authenticated replacement
 * finishes loading.
 */
export function listenForFrameActivations(
  doc: AuthenticatedDocument,
  signal: AbortSignal,
  enabled: () => boolean,
  emit: (event: FrameEvent) => void,
): void {
  const activate = (event: MouseEvent) => {
    if (!enabled()) return;
    const frameEvent = linkEvent(event, doc, classifyLocalActivation);
    if (!frameEvent) return;
    event.preventDefault();
    emit(frameEvent);
  };
  const page = pageDocument(doc);
  page.addEventListener("click", activate, { signal });
  page.addEventListener("auxclick", activate, { signal });
}
