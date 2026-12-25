import { useEffect, useRef, useState } from "react";

/** Whether a drag carries files, rather than a text or a link. */
export function carriesFiles(event: {
  dataTransfer: DataTransfer | null;
}): boolean {
  return event.dataTransfer?.types.includes("Files") === true;
}

/**
 * The files that the reader drags over the window while the dialog is open.
 * A drop anywhere gives them to `onFiles`, so that the browser never opens a
 * dropped file in place of the app. Return whether files are over the window
 * now. While `held`, a drop attaches nothing and nothing shows.
 *
 * The enters and the leaves of the window's elements are counted, because
 * the drag enters one element before it leaves the other, and not every
 * browser says where a leave goes.
 */
export function useFileDrop(
  held: boolean,
  onFiles: (files: readonly File[]) => void,
): boolean {
  const [over, setOver] = useState(false);
  const latest = useRef({ held, onFiles });
  latest.current = { held, onFiles };
  useEffect(() => {
    let depth = 0;
    const settle = (next: number) => {
      depth = Math.max(0, next);
      setOver(depth > 0);
    };
    const enter = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      settle(depth + 1);
    };
    const leave = (event: DragEvent) => {
      if (carriesFiles(event)) settle(depth - 1);
    };
    const move = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      if (event.dataTransfer)
        event.dataTransfer.dropEffect = latest.current.held ? "none" : "copy";
    };
    const drop = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      settle(0);
      if (!latest.current.held)
        latest.current.onFiles([...(event.dataTransfer?.files ?? [])]);
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", move);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", move);
      window.removeEventListener("drop", drop);
    };
  }, []);
  return over && !held;
}
