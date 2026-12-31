import { closestToTarget, propertyOf } from "../dom_methods.js";
import type { FrameNavigation } from "../frame_adapter.js";
import { frameLinkActivation } from "../navigation/activation.js";
import {
  LOGICAL_LINK_ATTRIBUTE,
  LOGICAL_TARGET_ATTRIBUTE,
} from "../navigation/logical.js";
import { parseBrowsingTarget } from "../navigation/target.js";
import type { PageLink, PageNode } from "../page_types.js";

import type { ProbeMetadata } from "./metadata.js";
import { navigation } from "./values.js";

const LINK = "data-mokly-frame-probe-link";
/** A static session takes identities only from the accepted probe map. */
export const probeNavigation =
  (doc: PageNode<Document>, metadata: ProbeMetadata, live: () => boolean) =>
  (event: MouseEvent): FrameNavigation | undefined => {
    const started = live();
    const link = closestToTarget(
      event,
      `[${started ? LOGICAL_LINK_ATTRIBUTE : LINK}]`,
    );
    if (
      !link ||
      propertyOf(link, "ownerDocument") !== doc ||
      !(
        link instanceof HTMLAnchorElement ||
        link instanceof HTMLAreaElement ||
        link instanceof SVGAElement
      )
    )
      return;
    const activation = frameLinkActivation(
      event,
      link.hasAttribute("download"),
    );
    if (!activation) return;
    if (started) return liveNavigation(link, activation);
    const index = link.getAttribute(LINK)!;
    const item = /^(0|[1-9]\d{0,3})$/.test(index)
      ? metadata.links[Number(index)]
      : undefined;
    return item
      ? {
          ...item,
          activation,
        }
      : undefined;
  };

function liveNavigation(
  link: PageLink,
  activation: FrameNavigation["activation"],
): FrameNavigation | undefined {
  const marker = link.getAttribute(LOGICAL_LINK_ATTRIBUTE);
  if (!marker) return;
  const separator = marker.indexOf("#");
  const target = parseBrowsingTarget(
    link.getAttribute(LOGICAL_TARGET_ATTRIBUTE),
  );
  const candidate = {
    screenPath: separator < 0 ? marker : marker.slice(0, separator),
    ...(separator < 0 ? {} : { fragment: marker.slice(separator + 1) }),
    target,
    activation,
  };
  if (navigation(candidate)) return candidate;
}
