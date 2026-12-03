/** Pure classification for logical activations in same-origin frames. */

import type { FrameEvent, FrameNavigation } from "../frame_adapter.js";
import { frameLinkActivation } from "../navigation/activation.js";
import { externalLinkActivation } from "../navigation/external.js";
import { logicalMarker, parseLogicalMarker } from "../navigation/logical.js";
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
  const link = (event.target as Element | null)?.closest?.("[data-mokly-link]");
  if (!link || !["a", "area"].includes(link.localName)) return;
  return classifyFrameActivation({
    altKey: event.altKey,
    button: event.button,
    ctrlKey: event.ctrlKey,
    metaKey: event.metaKey,
    shiftKey: event.shiftKey,
    download: link.hasAttribute("download"),
    eventType: event.type === "click" ? "click" : "auxclick",
    marker: link.getAttribute("data-mokly-link") ?? "",
    target: link.getAttribute("data-mokly-target"),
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
    const navigation = classifyLocalActivation(event);
    const url = navigation ? undefined : externalLinkActivation(event, doc);
    const frameEvent: FrameEvent | undefined = navigation
      ? { type: "navigation", navigation }
      : url
        ? { type: "external-link", url }
        : undefined;
    if (!frameEvent) return;
    event.preventDefault();
    emit(frameEvent);
  };
  doc.addEventListener("click", activate, { signal });
  doc.addEventListener("auxclick", activate, { signal });
}
