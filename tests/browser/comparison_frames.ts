/** The pane frame attributes that the comparison panes contract requires. */

import { expect, type Locator, type Request } from "@playwright/test";

import { currentDocumentPath } from "@mokly/model";

import {
  snapshotViewPath,
  viewRoute,
} from "../../packages/viewer/src/navigation/routes.js";

import {
  paneFrame,
  type FrameScheme,
  type Side,
} from "./comparison_sections.js";

/** Match the HTML artifact URLs that comparison panes read. */
export const PANE_DOCUMENT_URL =
  /\/(?:mokly-viewer\/diffs\/generations\/[^/]+\/snapshots|static\/mokly-generated)\/.+\.html$/u;

/** A pane fetch of the same current document that a normal frame can navigate to. */
export function isCurrentPaneFetch(request: Request): boolean {
  const { pathname } = new URL(request.url());
  return (
    request.resourceType() === "fetch" &&
    pathname.startsWith(`/${currentDocumentPath("")}`) &&
    pathname.endsWith(".html")
  );
}

export function currentPanePath(
  path: string,
  viewport: "desktop" | "mobile",
  scheme: FrameScheme = "light",
): string {
  return `/${currentDocumentPath(viewRoute(path, viewport, scheme))}`;
}

export function pinnedPaneAddress(
  generation: string,
  side: Side,
  path: string,
  viewport: "desktop" | "mobile",
  scheme: FrameScheme = "light",
): string {
  return new URL(
    side === "before"
      ? snapshotViewPath(side, path, viewport, scheme)
      : currentPanePath(path, viewport, scheme),
    generation,
  ).href;
}

/**
 * The absolute address of a generation root, ending in `/`, as a host on
 * `origin` serves it: an index's `comparisonUrl`, or the root of one of the
 * generation's snapshot documents.
 */
export function generationAddress(origin: string, address: string): string {
  return new URL(address.replace(/snapshots\/.*$/u, ""), `${origin}/`).href;
}

/**
 * Both pane frames of a section carry every attribute of the contract: the
 * frame marker, exactly `sandbox="allow-same-origin"`, `scrolling="no"`, a
 * `srcdoc` document and no `src`, and the requested document address for this
 * delivery, path, viewport and scheme.
 */
export async function expectPaneFrameAttributes(
  section: Locator,
  generation: string,
  delivery: "live" | "pinned",
  path: string,
  viewport: "desktop" | "mobile",
  scheme: FrameScheme = "light",
): Promise<void> {
  for (const side of ["before", "after"] as const satisfies Side[]) {
    const frame = paneFrame(section, side);
    await expect(frame).toHaveAttribute("data-mokly-comparison-frame", "");
    await expect(frame).toHaveAttribute("sandbox", "allow-same-origin");
    await expect(frame).toHaveAttribute("scrolling", "no");
    await expect(frame).toHaveAttribute("srcdoc", /\S/u);
    await expect(frame).not.toHaveAttribute("src");
    await expect(frame).toHaveAttribute(
      "data-mokly-preview-source",
      delivery === "pinned"
        ? pinnedPaneAddress(generation, side, path, viewport, scheme)
        : new URL(snapshotViewPath(side, path, viewport, scheme), generation)
            .href,
    );
    expect(
      await frame.evaluate(
        (element: HTMLIFrameElement) => element.contentDocument?.URL,
      ),
    ).toBe("about:srcdoc");
  }
}
