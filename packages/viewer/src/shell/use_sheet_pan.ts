/**
 * The pan of the compact layout's canvas for a selection that the reader
 * makes in the open panel sheet, or over which the reader opens the panel
 * sheet. A request lowers an expanded sheet to its compact height at once.
 * Once the selection is drawn, and a page scroll to it has ended and been
 * drawn, the canvas moves once, by `sheetPanDistance`, as the host, so the
 * move does not carry to the next entry. Three sources request it: the
 * containers, from the callbacks of the sheet's own controls; the panel
 * sheet that opens over a drawn selection, from the dock or the pill; and
 * the installation of a route that a press on a link in the panel
 * requested, such as a saved variant's row or a Used by link, which pans the
 * selection that the route names. A press outside the sheet, on the canvas
 * or in a frame, a sheet that closes, the wide layout, a switch to another
 * entry, and the next request drop a request that still waits, so a tap on
 * the canvas never pans it.
 */

import { useCallback, useLayoutEffect, useRef } from "react";

import type { Box } from "@mokly/frame";

import { useCanvasLayout } from "./canvas_layout.js";
import type { CanvasSelected } from "./canvas_selection.js";
import { measureSheetPan, sheetPanDistance } from "./canvas_sheet_pan.js";
import { useOwnedState } from "./entry_owner.js";
import { useOptionalShellFrameRegistry } from "./frame_registry.js";
import {
  useShellRoot,
  useShownCanvas,
  type PanelRoute,
} from "./root_context.js";
import type { ShellRoute } from "./routes.js";
import {
  labelsRead,
  readBox,
  sheetPanReady,
  type BoxRead,
  type PendingSheetPan,
  type SheetPanRequest,
} from "./sheet_pan_request.js";
import { useLatestShellStore, useShellStore } from "./store_context.js";

/** Whether a route is the route that a press on a panel link requested. */
function installed(route: ShellRoute, pressed: PanelRoute): boolean {
  return (
    route.view.kind === "target" &&
    route.view.target.entry.path === pressed.path &&
    route.instance === pressed.instance
  );
}

export interface SheetPan {
  /** Place a selection that the open panel sheet made or opens over. */
  request(request: SheetPanRequest): void;
}

/**
 * The sheet pan of a workspace, from its drawn canvas selection, the drawn
 * box of a selected instance, and the selection that the shown route names.
 * The request of an earlier `owner` goes with it.
 */
export function useSheetPan(
  selected: CanvasSelected | undefined,
  box: Box | undefined,
  routeNamed: () => CanvasSelected | undefined,
  owner: string | undefined,
): SheetPan {
  const store = useShellStore();
  const latest = useLatestShellStore(store);
  const wide = useCanvasLayout();
  const shell = useShellRoot();
  const elements = shell?.elements;
  // The root's element, which a render gives once the root mounts: its ref
  // attaches after the effects of the workspace inside it.
  const root = shell?.element;
  const handle = useShownCanvas()?.handle;
  const registry = useOptionalShellFrameRegistry();
  const [pending, setPending] = useOwnedState<PendingSheetPan | undefined>(
    owner,
    undefined,
  );
  const next = useRef(0);
  const open = store.state.sheet === "panel";
  const drop = useCallback(
    (id: number) =>
      setPending((current) => (current?.id === id ? undefined : current)),
    [setPending],
  );

  // The read of a box after a page scroll, which the next request or the
  // workspace's end stops.
  const reading = useRef<BoxRead>(undefined);
  useLayoutEffect(() => () => reading.current?.stop(), [owner]);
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
          if (!registry || target.kind === "frame") {
            scrolled(undefined);
            return;
          }
          reading.current = readBox(registry, scroll.session, target);
          void Promise.all([
            reading.current.box,
            labelsRead(registry, scroll.session),
          ]).then(([box]) => scrolled(box));
        });
    },
    [latest, registry, setPending, wide],
  );

  // A route that a press on a link in the panel requested selects in the
  // sheet: its installation requests the pan of the selection that it names.
  // The workspace of a new entry mounts with that installation. A press on
  // a link whose route is installed already, such as the page that shows,
  // installs nothing, so the press itself requests the pan, and it takes
  // the record, so a host that installs the same route again pans no more.
  const installation = store.state.routeInstallation;
  const latestNamed = useRef({ route: store.state.route, routeNamed });
  useLayoutEffect(() => {
    latestNamed.current = { route: store.state.route, routeNamed };
  });
  const panRoute = useCallback(() => {
    const target = latestNamed.current.routeNamed();
    if (target) request({ target });
  }, [request]);
  useLayoutEffect(() => {
    const pressed = elements?.takePanelRoute();
    if (pressed && installed(latestNamed.current.route, pressed)) panRoute();
  }, [elements, installation, panRoute]);
  useLayoutEffect(
    () =>
      elements?.onPanelPress((pressed) => {
        if (!installed(latestNamed.current.route, pressed)) return;
        elements.takePanelRoute();
        panRoute();
      }),
    [elements, panRoute],
  );

  // A panel sheet that opens over a drawn selection, from any opener,
  // requests its pan. A compare mode draws no selection, so it takes none.
  const shown = useRef(selected);
  useLayoutEffect(() => {
    shown.current = selected;
  }, [selected]);
  const wasOpen = useRef(open);
  useLayoutEffect(() => {
    const opened = open && !wasOpen.current;
    wasOpen.current = open;
    if (opened && shown.current && !wide) request({ target: shown.current });
  }, [open, request, wide]);

  // A press outside the sheet, or in a frame, drops a waiting request.
  const id = pending?.id;
  useLayoutEffect(() => {
    if (id === undefined || !root || !elements) return;
    const press = (event: Event) => {
      if (!(event.target instanceof Node) || !elements.inPanel(event.target))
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
  }, [drop, elements, id, registry, root]);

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
  const target = pending?.request.target;
  useLayoutEffect(() => {
    if (!placing || id === undefined || !target) return;
    if (!root || !elements || !handle) return;
    let frame: number | undefined;
    const observer = new MutationObserver(() => schedule());
    const attempt = () => {
      frame = undefined;
      const geometry = measureSheetPan(
        {
          entryBar: elements.entryBar.current,
          labelLayer: elements.labelLayer.current,
          panel: elements.panel.current,
          selectedFrameLabel: elements.selectedFrameLabel.current,
          selection: elements.selection.current,
        },
        target,
      );
      if (!geometry) return;
      observer.disconnect();
      const distance = sheetPanDistance(geometry);
      if (distance !== 0) handle.panBy(0, distance, "host");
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
  }, [drop, elements, handle, id, placing, root, target]);

  return { request };
}
