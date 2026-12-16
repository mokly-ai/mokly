/**
 * The entry's description in the Browse head. A description of more than
 * three lines shows its first three, which fade out, with a down arrow under
 * them that shows the rest. The arrow then points up and folds the text
 * again. A shorter description shows whole, with no arrow.
 *
 * The component measures the text in the browser, at each change of its
 * size, so a panel that grows or shrinks adds or removes the arrow. A static
 * render, which measures nothing, shows the whole text.
 */

import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type RefCallback,
} from "react";

import { CanvasIcon } from "../icons/canvas-icons.js";
import { useMergedRef } from "../merged-ref/merged-ref.js";

/** The count of lines that a folded description shows. */
const FOLDED_LINES = 3;

/** Whether the text of `element` takes more than the folded lines. */
function takesMoreLines(element: HTMLElement): boolean {
  const lineHeight = Number.parseFloat(getComputedStyle(element).lineHeight);
  if (!Number.isFinite(lineHeight) || lineHeight <= 0) return false;
  // One pixel of slack keeps a rounded height of exactly three lines whole.
  return element.scrollHeight > lineHeight * FOLDED_LINES + 1;
}

/** The description, folded to three lines when it is longer. */
export function InspectDescriptionText({
  contentRef,
  description,
}: {
  contentRef?: RefCallback<HTMLElement> | undefined;
  description: string;
}) {
  const id = useId();
  const own = useRef<HTMLParagraphElement | null>(null);
  const ref = useMergedRef(own, contentRef);
  const [long, setLong] = useState(false);
  // The text that the reader unfolded, so another entry's text starts folded.
  const [unfolded, setUnfolded] = useState<string | undefined>(undefined);
  const expanded = unfolded === description;

  useLayoutEffect(() => {
    const element = own.current;
    if (!element) return;
    const measure = () => setLong(takesMoreLines(element));
    measure();
    // A web font that loads later can change the count of lines, and a
    // folded description keeps its size, so no resize says so. A host page
    // can lack the font set.
    const fonts = document.fonts as FontFaceSet | undefined;
    fonts?.addEventListener("loadingdone", measure);
    const resize =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(measure);
    resize?.observe(element);
    return () => {
      fonts?.removeEventListener("loadingdone", measure);
      resize?.disconnect();
    };
  }, [description]);

  return (
    <div className="mbk-inspect-description-text mbk-reset">
      <p
        className="mbk-inspect-description mbk-reset"
        data-folded={long && !expanded ? "" : undefined}
        id={id}
        ref={ref}
        tabIndex={contentRef === undefined ? undefined : -1}
      >
        {description}
      </p>
      {long ? (
        <button
          type="button"
          aria-controls={id}
          aria-expanded={expanded}
          aria-label={expanded ? "Show less" : "Show more"}
          className="mbk-inspect-description-toggle mbk-reset"
          onClick={() => setUnfolded(expanded ? undefined : description)}
          title={expanded ? "Show less" : "Show more"}
        >
          <CanvasIcon name="chevron" size={14} />
        </button>
      ) : null}
    </div>
  );
}
