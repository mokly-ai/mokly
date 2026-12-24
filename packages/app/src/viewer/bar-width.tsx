import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { ReactNode, RefObject } from "react";

/**
 * Choose the viewer top bar's composition from the width of `root`, the
 * app-owned `.fo-viewer-screen` element that the bar spans and that the
 * shared `viewer-bar.css` makes the bar's container. Its rule decides: the
 * full row when the five cloud controls fit beside the package's own, or else
 * the publication and More. The returned probe is a part that only the full
 * bar draws, a hidden 1px box beside `root`, so it has a box exactly when the
 * rule holds. Observing it also reports a change of the reader's text size,
 * which no change to the bar's own width does.
 *
 * The bar is compact until the first measurement, which runs before the first
 * paint, and it stays compact when the shared styles are missing, because an
 * unstyled probe has no width. Render the returned probe inside `root`.
 */
export function useViewerBarWidth(root: RefObject<HTMLElement | null>): {
  compact: boolean;
  probe: ReactNode;
} {
  const full = useRef<HTMLSpanElement>(null);
  const [compact, setCompact] = useState(true);
  useLayoutEffect(() => {
    const bar = root.current;
    const probe = full.current;
    if (bar === null || probe === null) return;
    const measure = () => {
      setCompact(probe.getBoundingClientRect().width <= 0);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    observer.observe(probe);
    return () => observer.disconnect();
  }, [root]);
  return {
    compact,
    probe: (
      <span
        aria-hidden="true"
        ref={full}
        className="fo-viewer-bar-probe fo-full-bar-only"
      />
    ),
  };
}

/** Without a measured width the bar is compact, which fits every width. */
const CompactBarContext = createContext(true);

/** Give the bar beneath the composition its width chose. */
export function CompactBarProvider({
  compact,
  children,
}: {
  compact: boolean;
  children: ReactNode;
}) {
  return (
    <CompactBarContext.Provider value={compact}>
      {children}
    </CompactBarContext.Provider>
  );
}

/**
 * Whether the viewer's top bar draws its compact composition. The fallback
 * bar and both package slots read it through the bar's placement, so
 * they always agree.
 */
export function useCompactBar(): boolean {
  return useContext(CompactBarContext);
}
