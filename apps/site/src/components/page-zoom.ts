/**
 * The zoom that the zoom island, `zoom-island.js`, gives the page, for the
 * islands that measure it. Under a zoom `getBoundingClientRect()`, the
 * pointer and the window's size are in the window's pixels, while a computed
 * style, `scrollTop` and a length that a script writes are in the page's
 * pixels. One pixel of the page is `pageZoom()` pixels of the window. The
 * zoom island fires `resize` on the window after each change.
 */

/** The page's zoom, where 1 is 100%. */
export function pageZoom(): number {
  const zoom = Number.parseFloat(
    getComputedStyle(document.documentElement).zoom,
  );
  return zoom > 0 ? zoom : 1;
}

/** Whether the page has at least a width, in its own pixels. */
export interface PageWidth {
  readonly matches: boolean;
  /** Calls the listener with the new answer each time that it changes. */
  onChange(listener: (matches: boolean) => void): void;
}

/**
 * Follow the breakpoint of the stylesheets at `width`, which the zoom moves:
 * at 200% the page reaches 768px in a window of 1536px.
 */
export function pageFrom(width: number): PageWidth {
  const matches = () =>
    window.matchMedia(`(min-width: ${width * pageZoom()}px)`).matches;
  return {
    get matches() {
      return matches();
    },
    onChange(listener) {
      let last = matches();
      window.addEventListener("resize", () => {
        const now = matches();
        if (now === last) return;
        last = now;
        listener(now);
      });
    },
  };
}
