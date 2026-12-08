/**
 * The pan of the compact layout's canvas for a selection that the reader
 * makes in the open panel sheet, or over which the reader opens the panel
 * sheet. A request lowers an expanded sheet to its compact height at once.
 * Once the selection is drawn, and a page scroll to it has ended and been
 * drawn, the canvas moves once, by `sheetPanDistance`. The panel sheet
 * that opens over a drawn selection, from the dock or the pill, requests
 * the pan here. The containers request it from the callbacks of the sheet's
 * controls, and a saved variant's link row in the Browse tab's Variants
 * requests it here. A
 * press outside the sheet, on the canvas or in a frame, a sheet that closes,
 * the wide layout, and the next request drop a request that still waits, so
 * a tap on the canvas never pans it. The wide layout makes no request.
 */

import { useCallback, useLayoutEffect, useRef, useState } from "react";

import type { Box } from "@mokly/frame";

import { useCanvasLayout } from "./canvas_layout.js";
import type { CanvasSelected } from "./canvas_selection.js";
import { measureSheetPan, sheetPanDistance } from "./canvas_sheet_pan.js";
import { useOptionalShellFrameRegistry } from "./frame_registry.js";
import { useShellRoot, useShownCanvas } from "./root_context.js";
import {
  readBox,
  sheetPanReady,
  type BoxRead,
  type PendingSheetPan,
  type SheetPanRequest,
} from "./sheet_pan_request.js";
import { useLatestShellStore, useShellStore } from "./store_context.js";

export type { SheetPanRequest } from "./sheet_pan_request.js";

export interface SheetPan {
  /** Place a selection that the open panel sheet made or opens over. */
  request(request: SheetPanRequest): void;
}

/** The panel sheet in a shell root. */
const PANEL_SHEET = '[data-floating-panel="right"]';

/**
 * The target of a press on a saved variant's link row in the Variants
 * list: the selected frame for the row of the page that shows, else the
 * frame that the variant's own page selects next.
 */
function linkTarget(
  link: Element,
  selected: CanvasSelected | undefined,
): SheetPanRequest["target"] {
  const frame = selected?.kind === "frame" ? selected.frame : undefined;
  return link.hasAttribute("aria-current") && frame !== undefined
    ? { kind: "frame", frame }
    : { kind: "new-frame", leaving: frame };
}

/**
 * The sheet pan of a workspace, from its canvas selection and the drawn box
 * of a selected instance.
 */
export function useSheetPan(
  selected: CanvasSelected | undefined,
  box: Box | undefined,
): SheetPan {
  const store = useShellStore();
  const latest = useLatestShellStore(store);
  const wide = useCanvasLayout();
  // The shell root's element, which a render gives once the root mounts:
  // the root's ref attaches after the effects of the workspace inside it.
  const shell = useShellRoot();
  const root = shell?.element;
  const variants = shell?.elements.variants;
  const handle = useShownCanvas()?.handle;
  const registry = useOptionalShellFrameRegistry();
  const [pending, setPending] = useState<PendingSheetPan>();
  const next = useRef(0);
  const open = store.state.sheet === "panel";
  const drop = useCallback(
    (id: number) =>
      setPending((current) => (current?.id === id ? undefined : current)),
    [],
  );

  // The read of a box after a page scroll, which the next request or the
  // workspace's end stops.
  const reading = useRef<BoxRead>(undefined);
  useLayoutEffect(() => () => reading.current?.stop(), []);
  const request = useCallback(
    (request: SheetPanRequest) => {
      if (wide) return;
      const state = latest.current.state;
      if (state.sheet === "panel" && state.sheetExpanded)
        latest.current.setSheetExpanded(false);
      const ticket = (next.current += 1);
      reading.current?.stop();
      reading.current = undefined;
      setPending({ id: ticket, request, scrolled: undefined });
      const { scroll, target } = request;
      if (!scroll) return;
      const scrolled = (box: Box | undefined) =>
        setPending((current) =>
          current?.id === ticket ? { ...current, scrolled: { box } } : current,
        );
      void scroll.done
        .catch(() => undefined)
        .then(() => {
          if (ticket !== next.current) return;
          if (!registry || target.kind !== "instance") {
            scrolled(undefined);
            return;
          }
          reading.current = readBox(registry, scroll.session, target.key);
          void reading.current.box.then(scrolled);
        });
    },
    [latest, registry, wide],
  );

  // A saved variant's row in the Browse tab's Variants list is a link, and
  // no callback hears it: the shell's navigation opens the variant's page,
  // whose route selects the variant's frame. So a press on such a link
  // requests the pan here. The set's own example row calls back, and its
  // container requests the pan there.
  const shown = useRef(selected);
  useLayoutEffect(() => {
    shown.current = selected;
  }, [selected]);
  useLayoutEffect(() => {
    if (!root || !variants || wide) return;
    const choose = (event: MouseEvent) => {
      const list = variants.current;
      const link =
        event.target instanceof Element
          ? event.target.closest("a[href]")
          : null;
      if (!list || !link || !list.contains(link)) return;
      if (event.button !== 0 || event.metaKey || event.ctrlKey) return;
      if (event.shiftKey || event.altKey) return;
      request({ target: linkTarget(link, shown.current) });
    };
    root.addEventListener("click", choose, true);
    return () => root.removeEventListener("click", choose, true);
  }, [request, root, variants, wide]);

  // A press outside the sheet, or in a frame, drops a waiting request.
  const id = pending?.id;
  useLayoutEffect(() => {
    if (id === undefined || !root) return;
    const press = (event: Event) => {
      const sheet = root.querySelector(PANEL_SHEET);
      if (!(event.target instanceof Node) || !sheet?.contains(event.target))
        drop(id);
    };
    root.addEventListener("pointerdown", press, true);
    const unsubscribe = registry?.subscribeEvents((_session, event) => {
      if (event.type === "canvas-press") drop(id);
    });
    return () => {
      root.removeEventListener("pointerdown", press, true);
      unsubscribe?.();
    };
  }, [drop, id, registry, root]);

  // A panel sheet that opens over a drawn selection, from any opener,
  // requests its pan. Changes draws no selection, so it takes none.
  const wasOpen = useRef(open);
  useLayoutEffect(() => {
    const opened = open && !wasOpen.current;
    wasOpen.current = open;
    if (opened && shown.current && !wide) request({ target: shown.current });
  }, [open, request, wide]);

  // A sheet that closes, or the wide layout, drops a waiting request.
  const closed = !open;
  useLayoutEffect(() => {
    if (id !== undefined && (wide || closed)) drop(id);
  }, [closed, drop, id, wide]);

  // Once the selection is drawn, place it on the next frame, after the
  // canvas's own layout; wait for the marks while they do not show yet.
  const placing =
    pending !== undefined &&
    open &&
    !wide &&
    sheetPanReady(pending, selected, box);
  useLayoutEffect(() => {
    if (!placing || id === undefined || !root || !handle) return;
    let frame: number | undefined;
    const observer = new MutationObserver(() => schedule());
    const attempt = () => {
      frame = undefined;
      const geometry = measureSheetPan(root);
      if (!geometry) return;
      observer.disconnect();
      const distance = sheetPanDistance(geometry);
      if (distance !== 0) handle.panBy(0, distance);
      drop(id);
    };
    const schedule = () => {
      frame ??= requestAnimationFrame(attempt);
    };
    observer.observe(root, {
      attributes: true,
      childList: true,
      subtree: true,
    });
    schedule();
    return () => {
      observer.disconnect();
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [drop, handle, id, placing, root]);

  return { request };
}
