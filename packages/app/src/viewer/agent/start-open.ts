import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { ReactNode, RefCallback } from "react";

import type { MoklyViewerHandle } from "@mokly/viewer";

/** The request to show the Agent tab after a start, and what it reads. */
export interface StartOpen {
  /**
   * Ask to show the tab on `branch`, the branch that a start made, and on a
   * phone to open the right panel's sheet, unless `sheet` is false.
   */
  request: (branch: string, sheet?: boolean) => void;
  /**
   * The tab that the host names to the package while the request shows it,
   * and nothing otherwise, so the reader's choices keep the tab.
   */
  named: string | undefined;
  /** Receives the package's handle once it shows the address's catalogue. */
  viewerRef: RefCallback<MoklyViewerHandle>;
  /** Hears whether the tab's content is mounted, through `MountSignal`. */
  onContentMounted: (mounted: boolean) => void;
}

/**
 * The request to show the Agent tab after a start. The package mounts the
 * tab's content only in the right panel beside an entry, so the request waits
 * until the package gives its handle and the content mounts: a screen that
 * the new catalogue lacks, or the catalogue's home, keeps it until the reader
 * opens an entry. Then the host names the tab and the handle opens the right
 * panel's sheet on a phone, once. The request lives in the app, so it
 * survives a remount of the viewer, and it belongs to the branch that the
 * start made: once the viewer shows another branch, the request is gone.
 */
export function useStartOpen(input: {
  /** The ID of the Agent tab. */
  tab: string;
  /** The branch that the viewer shows. */
  branch: string | undefined;
  /** Hears the tab once the request names it, as a reader's choice. */
  onNamed: (tab: string) => void;
}): StartOpen {
  const { tab, branch, onNamed } = input;
  const [requested, setRequested] = useState<{
    branch: string;
    sheet: boolean;
  }>();
  const [mounted, setMounted] = useState(false);
  const handle = useRef<MoklyViewerHandle | null>(null);
  const [shown, setShown] = useState(false);
  const viewerRef = useCallback((next: MoklyViewerHandle | null) => {
    handle.current = next;
    setShown(next !== null);
  }, []);
  const request = useCallback(
    (made: string, sheet = true) => setRequested({ branch: made, sheet }),
    [],
  );

  // The viewer of another branch drops the request in the commit that shows
  // that branch, so no render names the tab beside that branch's entry.
  useEffect(() => {
    if (requested !== undefined && requested.branch !== branch)
      setRequested(undefined);
  }, [requested, branch]);

  const named = requested !== undefined && shown && mounted ? tab : undefined;
  const sheet = requested?.sheet === true;
  useEffect(() => {
    if (named === undefined) return;
    onNamed(named);
    setRequested(undefined);
    if (sheet) handle.current?.showPanel();
  }, [named, sheet, onNamed]);

  return { request, named, viewerRef, onContentMounted: setMounted };
}

/**
 * A host tab's content, which tells `onMounted` when it mounts and when it
 * unmounts. The package mounts that content only in the right panel beside
 * an entry, while the host gives the tab. It tells before paint, so the tab
 * that a request names shows in the first frame of the right panel.
 */
export function MountSignal({
  children,
  onMounted,
}: {
  children: ReactNode;
  onMounted: (mounted: boolean) => void;
}): ReactNode {
  useLayoutEffect(() => {
    onMounted(true);
    return () => onMounted(false);
  }, [onMounted]);
  return children;
}
