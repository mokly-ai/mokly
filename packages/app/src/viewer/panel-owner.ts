import { useCallback, useMemo, useRef, useState } from "react";
import type { RefCallback } from "react";

import type { MoklyViewerHandle } from "@mokly/viewer";

/**
 * The one owner of the viewer's right panel in the app: the tab that it
 * shows, as the reader chose it or a host tab's request named it, and the
 * package's handle, which opens and closes the panel's sheet. The Agent tab
 * and the Comments tab both read and name the tab through it, so the app
 * keeps no second copy of either.
 */
export interface PanelOwner {
  /** The right panel's current tab, or nothing before the first report. */
  tab: string | undefined;
  /** Hear a tab that the reader chose, or that a request named. */
  choose: (tab: string) => void;
  /** The package's handle while it shows the address's catalogue. */
  handle: () => MoklyViewerHandle | null;
  /** Whether the package gives its handle now. */
  shown: boolean;
  /** Receives the package's handle once it shows the address's catalogue. */
  viewerRef: RefCallback<MoklyViewerHandle>;
}

/** The owner of the right panel, which the viewer screen makes once. */
export function usePanelOwner(): PanelOwner {
  const [tab, setTab] = useState<string>();
  const held = useRef<MoklyViewerHandle | null>(null);
  const [shown, setShown] = useState(false);
  const viewerRef = useCallback((next: MoklyViewerHandle | null) => {
    held.current = next;
    setShown(next !== null);
  }, []);
  const handle = useCallback(() => held.current, []);
  return useMemo(
    () => ({ tab, choose: setTab, handle, shown, viewerRef }),
    [tab, handle, shown, viewerRef],
  );
}

/**
 * What the viewer host takes of the panel: the tab that a request names for
 * one render, the first of `named` that names one, the owner's choices, and
 * the handle's receiver.
 */
export function panelProps(
  owner: PanelOwner,
  named: readonly (string | undefined)[],
): {
  panel: { tab: string | undefined; onChange: (tab: string) => void };
  viewerRef: RefCallback<MoklyViewerHandle>;
} {
  return {
    panel: {
      tab: named.find((tab) => tab !== undefined),
      onChange: owner.choose,
    },
    viewerRef: owner.viewerRef,
  };
}
