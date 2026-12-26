/**
 * Viewer-owned frame for one accepted historical or comparison presentation.
 * This container keeps the read-only guard of the frame's document;
 * `@mokly/ui/preview-frame` draws the `<iframe>` element.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";

import { propertyOf } from "@mokly/frame/internal";
import { PreviewIframe } from "@mokly/ui/preview-frame";

import {
  forwardCanvasInput,
  type FrameCanvasInput,
} from "../previews/canvas_input.js";
import type { SnapshotPresentation } from "../previews/presentation.js";
import { presentedDocument } from "../previews/presented_document.js";
import { enforcePreviewReadOnly } from "../previews/read_only.js";

import { useDocumentScroll } from "./canvas_document_scroll.js";
import type { CanvasInputListener } from "./canvas_input.js";
import { useRetryContent } from "./retry_focus.js";
import { useCanvasKeys } from "./shell_key_sheet.js";

/** What a comparison pane adds to the shared read-only frame. */
export interface ComparisonFrameOptions {
  /** The frame element the pane's shared viewport scrolls. */
  frame: RefObject<HTMLIFrameElement | null>;
  /** Show a same-document anchor target by moving the shared viewport. */
  reveal(target: Element): void;
}

/**
 * Forward the canvas input of the frame's presented documents while a
 * listener is given, to the latest listener, with the frame element, so a
 * zoom keeps its point in the frame. While `forwardScroll` is true, the
 * documents forward their plain wheel too.
 */
function useCanvasInput(
  frame: RefObject<HTMLIFrameElement | null>,
  listener: CanvasInputListener | undefined,
  forwardScroll: boolean,
): void {
  const latest = useRef(listener);
  latest.current = listener;
  const forwards = listener !== undefined;
  const input = useRef<FrameCanvasInput | undefined>(undefined);
  const scroll = useRef(forwardScroll);
  scroll.current = forwardScroll;
  const canvasKeys = useCanvasKeys();
  const keys = useRef(canvasKeys);
  keys.current = canvasKeys;
  useEffect(() => {
    const element = frame.current;
    if (!element || !forwards) return;
    const forwarding = forwardCanvasInput(element, (event) =>
      latest.current?.(event, element),
    );
    forwarding.scroll(scroll.current);
    forwarding.keys(keys.current);
    input.current = forwarding;
    return () => {
      input.current = undefined;
      forwarding.dispose();
    };
  }, [forwards, frame]);
  useEffect(() => {
    input.current?.scroll(forwardScroll);
  }, [forwardScroll]);
  useEffect(() => {
    input.current?.keys(canvasKeys);
  }, [canvasKeys]);
}

/**
 * Render a reachable, script-disabled snapshot document from `srcdoc`. A
 * comparison pane's frame is marked as such and is never user-scrollable: its
 * document is scrolled only by the pane's shared viewport. A frame on the
 * canvas can forward the canvas input of its document to `canvasInput`, and
 * it offers itself to the recovery above, such as the previous version's
 * Try again, as the content that takes focus.
 */
export function SnapshotFrame(props: {
  /**
   * Receives the zoom gestures, canvas keys and focus from inside the
   * document, with the frame element.
   */
  canvasInput?: CanvasInputListener | undefined;
  comparison?: ComparisonFrameOptions;
  /**
   * Whether the document forwards its plain wheel to the canvas, in place of
   * its own scroll, because the frame is not the canvas's active frame.
   */
  forwardScroll?: boolean | undefined;
  presentation: SnapshotPresentation;
  title: string;
}) {
  const own = useRef<HTMLIFrameElement>(null);
  const frame = props.comparison?.frame ?? own;
  const reveal = props.comparison?.reveal;
  const [registered, setRegistered] = useState<SnapshotPresentation>();
  useEffect(
    () =>
      frame.current
        ? enforcePreviewReadOnly(frame.current, props.presentation, {
            ...(reveal ? { reveal } : {}),
            ...(props.presentation.fonts
              ? {
                  presented: () => setRegistered(props.presentation),
                }
              : {}),
          })
        : undefined,
    [frame, props.presentation, reveal],
  );
  useCanvasInput(frame, props.canvasInput, props.forwardScroll ?? false);
  const scrollBy = useCallback(
    (top: number) => {
      const doc = frame.current && presentedDocument(frame.current);
      const view = doc && propertyOf(doc, "defaultView");
      view?.scrollBy({ top, behavior: "instant" });
    },
    [frame],
  );
  useDocumentScroll(scrollBy);
  const comparison = props.comparison !== undefined;
  // A comparison pane's frame follows the recovery of its comparison stage.
  useRetryContent(comparison ? undefined : own);
  return (
    <PreviewIframe
      busy={
        props.presentation.fonts !== undefined &&
        registered !== props.presentation
      }
      data={{
        "data-mokly-comparison-frame": comparison ? "" : undefined,
        "data-mokly-preview-frame": comparison ? undefined : "",
        "data-mokly-preview-source": props.presentation.sourceAddress,
      }}
      ref={frame}
      scrollable={!comparison}
      srcDoc={props.presentation.srcdoc}
      title={props.title}
    />
  );
}
