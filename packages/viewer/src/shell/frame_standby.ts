/**
 * The standby of one canvas frame, under the
 * [standby contract](../../../../docs/protocol/mokly-shell-standby.md). A
 * shown frame of the shown screen that matches a frame of the screen that
 * waits by viewport and scheme loads that screen's page in an element
 * behind its live page. The adapter mounts the page at once, with pending
 * usage, and no session of the shell holds it, so nothing of the shell sees
 * it until the switch. A mount that fails, that a later load ends, or that
 * reports a failure ends the standby of its frame only, with no message,
 * and the frame loads no new one for that load. The standby is ready
 * when its mount is, and it has painted two animation frames later. The
 * page of a live view opens as the frame would open it after the switch,
 * under `live_screen_frame.ts`, so the frame can take it, and it starts
 * only once the session takes it.
 */

import { useLayoutEffect, useReducer } from "react";

import type { FrameAdapter, FrameMount, FrameOpening } from "@mokly/frame";
import { watchSameOriginRemount } from "@mokly/frame/internal";

import type {
  ShellCatalogueRoutedEntry,
  ShellCatalogueScreen,
} from "../catalogue/scoped_types.js";

import type { Catalogue } from "./catalogue.js";
import { isFrameFailure } from "./frame_failure.js";
import {
  releaseStandby,
  standbyReports,
  standbyUsable,
  type FrameStandby,
  type FrameStandbyTarget,
} from "./frame_standby_record.js";
import type { LiveScreenChoice } from "./live_screen_frame.js";
import { frameSource, resolvedFrameSource } from "./stage_sources.js";
import type { StandbyScreen } from "./standby_owner.js";
import { currentScreen } from "./standby_request.js";
import { destinationViewport } from "./store_browser_urls.js";
import { routeColorScheme } from "./store_filters.js";
import { canvasFrames, type CanvasFramesInput } from "./workspace_canvas.js";

/** What decides whether a frame loads a standby. */
export interface StandbyFrame {
  /** Whether the canvas leaves the frame out. */
  away: boolean;
  /** What decides the frames that the canvas shows now. */
  canvas: CanvasFramesInput;
  catalogue: Catalogue;
  /** Whether the frame mounts its pages through its shell's adapter. */
  enabled: boolean;
  entry: ShellCatalogueRoutedEntry;
  /** The frame registry that mounts the frame's pages. */
  registry: object | undefined;
  scheme: "dark" | "light";
  /** The live screen of the frame's view of the screen `next`, if any. */
  screen?(
    next: string,
    view: ShellCatalogueScreen["views"][number],
    source: string,
  ): LiveScreenChoice;
  viewport: "desktop" | "mobile";
}

/**
 * The page that a frame's standby loads for the screen that waits: the
 * page of that screen's view at the frame's viewport and scheme, when the
 * canvas shows that frame of the screen after the click. The next selection
 * comes from the link under the navigation's rule, and the canvas's own
 * calculation gives its shown frames. A frame that the canvas leaves out, a
 * frame of another kind of entry, and a frame that has no match load none.
 * Nor does a frame of another deployment or frame registry than the
 * intent's, also before the owner hears of it.
 */
export function standbyTarget(
  screen: StandbyScreen | undefined,
  frame: StandbyFrame,
): FrameStandbyTarget | undefined {
  if (!screen || frame.away || !frame.enabled) return;
  if (
    screen.registry !== frame.registry ||
    screen.deploymentId !== frame.catalogue.publicModel.deploymentId
  )
    return;
  if (frame.entry.kind !== "screen" || frame.entry.path === screen.entryPath)
    return;
  const next = currentScreen(frame.catalogue, screen.entryPath);
  const view = next?.views.find(
    (candidate) =>
      candidate.viewport === frame.viewport &&
      candidate.colorScheme === frame.scheme,
  );
  const source = next && frameSource(next, view, screen.fragment);
  if (!next || !view || !source || !shownAfterClick(screen, frame, next))
    return;
  // The frame waits to know where a live page mounts.
  const live = frame.screen?.(next.path, view, source);
  if (live === "pending") return;
  return {
    key: `${screen.id}:${screen.load}`,
    id: screen.id,
    page: next.path,
    source,
    detailId: screen.detailId,
    ...(live ? { screen: live } : {}),
  };
}

/** Whether the canvas shows the frame's match of `next` after the click. */
function shownAfterClick(
  screen: StandbyScreen,
  frame: StandbyFrame,
  next: ShellCatalogueScreen,
): boolean {
  const kept = frame.canvas.selection;
  const selection = {
    colorScheme: routeColorScheme(screen, frame.catalogue, kept.colorScheme),
    viewport: destinationViewport(screen.viewport, kept.viewport, true),
  };
  const key = `${frame.viewport}-${frame.scheme}`;
  return canvasFrames(
    { entry: next, variants: [] },
    { ...frame.canvas, selection },
  ).frames.some((plan) => plan.key === key && !plan.hidden);
}

/**
 * The standby's element while it waits behind the live page: before the
 * switch, and after it while the frame waits before it shows the standby's
 * page, such as for a deployment check.
 */
export function shownStandby(
  standby: FrameStandby | undefined,
  frame: {
    generation: number;
    page: string | undefined;
    source: string | undefined;
  },
  adapter: FrameAdapter | undefined,
  baseUrl: string | URL | undefined,
) {
  if (!standby || !standbyUsable(standby)) return;
  const waits =
    frame.page !== standby.page ||
    (frame.generation === standby.generation && frame.source === undefined);
  if (!waits) return;
  const live = standby.screen;
  const base = live ? live.baseUrl : baseUrl;
  const opening = standbyOpening(standby, live?.adapter ?? adapter, base);
  return {
    generation: standby.generation,
    ref: standby.ref,
    sandbox: opening?.sandbox,
    src: opening?.src ?? resolvedFrameSource(standby.source, base),
  };
}

/**
 * The attributes with which `adapter` opens the standby's element, asked
 * once for each standby. The live element that takes the standby keeps them.
 */
function standbyOpening(
  standby: FrameStandby,
  adapter: FrameAdapter | undefined,
  baseUrl: string | URL | undefined,
): FrameOpening | undefined {
  standby.opening ??= {
    value: adapter?.opening?.(
      new URL(standby.source, baseUrl ?? document.baseURI),
      window.location.origin,
      standby.screen ? { live: true } : undefined,
    ),
  };
  return standby.opening.value;
}

/** What mounts a frame's standby. */
export interface StandbyMountInput {
  adapter: FrameAdapter | undefined;
  baseUrl: string | URL | undefined;
  /** Whether the mount asks for canvas input, with its settings. */
  canvas: Required<Pick<FrameMount, "canvasKeys" | "canvasScroll">> | undefined;
}

/**
 * Mount the standby once its element is in the document, and let it go
 * when the frame drops it, unless a session took it at the switch. The
 * frame renders again when the standby is ready, has painted, or failed.
 */
export function useStandbyMount(
  standby: FrameStandby | undefined,
  input: StandbyMountInput,
): void {
  const [, changed] = useReducer((value: number) => value + 1, 0);
  const { canvas } = input;
  const live = standby?.screen;
  const adapter = input.adapter && (live?.adapter ?? input.adapter);
  const baseUrl = live ? live.baseUrl : input.baseUrl;
  useLayoutEffect(() => {
    if (!standby) return;
    standby.holders += 1;
    const element = standby.element;
    if (element && adapter && !standby.mount && !standby.released) {
      const url = new URL(
        standby.source,
        baseUrl ?? element.ownerDocument.baseURI,
      );
      const fail = () => {
        if (
          !standbyReports(standby) ||
          standby.adopted ||
          standby.state === "failed"
        )
          return;
        standby.state = "failed";
        changed();
      };
      standby.settings = canvas;
      standby.forward = (event) => {
        if (
          event.type === "error" &&
          isFrameFailure(event.code, standby.state === "loading")
        )
          fail();
      };
      standby.mount = Promise.resolve().then(() =>
        adapter.mount(element, {
          ...(canvas ? { canvasInput: true, ...canvas } : {}),
          onEvent: standby.receiver,
          signal: standby.controller.signal,
          url,
          usage: standby.usage,
        }),
      );
      standby.mount.then(
        (mounted) => {
          if (standby.released) {
            mounted.dispose();
            return;
          }
          standby.mounted = mounted;
          if (standby.adopted || standby.state !== "loading") return;
          standby.state = "ready";
          watchSameOriginRemount(
            element,
            url,
            standby.watch.signal,
            fail,
            fail,
          );
          changed();
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              if (!standbyReports(standby) || standby.state !== "ready") return;
              standby.state = "painted";
              changed();
            }),
          );
        },
        () => fail(),
      );
    }
    return () => {
      standby.holders -= 1;
      // A session that takes the standby in this commit claims it before
      // the task ends.
      queueMicrotask(() => {
        if (standby.holders === 0) releaseStandby(standby);
      });
    };
  }, [standby]);
}
