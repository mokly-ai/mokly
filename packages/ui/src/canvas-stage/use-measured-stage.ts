import { useLayoutEffect, useState, type RefObject } from "react";

import type { CanvasRect } from "./canvas-view.js";

export function isMeasuredStage(
  stage: CanvasRect | undefined,
): stage is CanvasRect {
  return stage !== undefined && stage.width > 0 && stage.height > 0;
}

function sameRect(first: CanvasRect | undefined, second: CanvasRect): boolean {
  return (
    first !== undefined &&
    first.left === second.left &&
    first.top === second.top &&
    first.width === second.width &&
    first.height === second.height
  );
}

/**
 * The stage that a box covers, kept while it resizes. A change of the
 * canvas's insets resizes the box, so it refits like a change of the
 * canvas.
 */
export function useMeasuredStage(box: RefObject<HTMLDivElement | null>) {
  const [stage, setStage] = useState<CanvasRect>();
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const measure = () => {
      const next = {
        height: element.clientHeight,
        left: element.offsetLeft,
        top: element.offsetTop,
        width: element.clientWidth,
      };
      setStage((current) => (sameRect(current, next) ? current : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [box]);
  return stage;
}
