/**
 * The scroll of the one document that a fixed canvas holds. The canvas takes
 * the wheel around the document's frame, and the frame gives the way to
 * scroll its document, which depends on how the frame was mounted.
 */

import { createContext, useContext, useEffect } from "react";
import type { RefObject } from "react";

/** Scroll a document down by a distance in CSS pixels, or up for a negative one. */
export type DocumentScroll = (deltaY: number) => void;

/** Where the frame on a fixed canvas gives its document's scroll. */
export const DocumentScrollContext = createContext<
  RefObject<DocumentScroll | null> | undefined
>(undefined);

/**
 * Give the canvas that holds this frame the scroll of its document. `scroll`
 * keeps its identity while the frame shows.
 */
export function useDocumentScroll(scroll: DocumentScroll): void {
  const target = useContext(DocumentScrollContext);
  useEffect(() => {
    if (!target) return;
    target.current = scroll;
    return () => {
      if (target.current === scroll) target.current = null;
    };
  }, [scroll, target]);
}
