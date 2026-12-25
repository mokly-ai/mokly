import { useEffect, useRef, useState } from "react";
import type { DragEvent as ReactDragEvent } from "react";

import { carriesFiles } from "../panels/feedback-drop";

/** The drag events of the composer's own element. */
interface DropHandlers {
  onDragEnter: (event: ReactDragEvent) => void;
  onDragLeave: (event: ReactDragEvent) => void;
  onDragOver: (event: ReactDragEvent) => void;
  onDrop: (event: ReactDragEvent) => void;
}

/**
 * The files that the reader drags over a composer. A drop on it gives them to
 * `onFiles`. While `held`, a drop attaches nothing and nothing shows. A drop
 * that misses the composer opens no file in place of the app, so the reader
 * keeps the message.
 *
 * The enters and the leaves of the composer's elements are counted, because
 * the drag enters one element before it leaves the other.
 */
export function useComposerDrop(
  held: boolean,
  onFiles: (files: readonly File[]) => void,
): { over: boolean; handlers: DropHandlers } {
  const [over, setOver] = useState(false);
  const depth = useRef(0);
  const settle = (next: number) => {
    depth.current = Math.max(0, next);
    setOver(depth.current > 0);
  };

  useEffect(() => {
    const miss = (event: DragEvent) => {
      if (!carriesFiles(event) || event.defaultPrevented) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "none";
    };
    window.addEventListener("dragover", miss);
    window.addEventListener("drop", miss);
    return () => {
      window.removeEventListener("dragover", miss);
      window.removeEventListener("drop", miss);
    };
  }, []);

  return {
    over: over && !held,
    handlers: {
      onDragEnter: (event) => {
        if (!carriesFiles(event)) return;
        event.preventDefault();
        settle(depth.current + 1);
      },
      onDragLeave: (event) => {
        if (carriesFiles(event)) settle(depth.current - 1);
      },
      onDragOver: (event) => {
        if (!carriesFiles(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = held ? "none" : "copy";
      },
      onDrop: (event) => {
        if (!carriesFiles(event)) return;
        event.preventDefault();
        settle(0);
        if (!held) onFiles([...event.dataTransfer.files]);
      },
    },
  };
}
