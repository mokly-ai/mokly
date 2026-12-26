/**
 * The standby of one canvas frame, under the
 * [standby contract](../../../../docs/protocol/mokly-shell-standby.md). A
 * shown frame of the shown screen that matches a frame of the screen that
 * waits by viewport and scheme loads that screen's page in an element
 * behind its live page. The adapter mounts the page at once, with pending
 * usage, and no session of the shell holds it, so nothing of the shell sees
 * it until the switch. A mount that fails, that a later load ends, or that
 * reports a failure ends the standby with no message. The standby is ready
 * when its mount is, and it has painted two animation frames later.
 */

import { useLayoutEffect, useReducer } from "react";

import type { FrameAdapter, FrameMount, FrameOpening } from "@mokly/frame";
import { watchSameOriginRemount } from "@mokly/frame/internal";

import type { ShellCatalogueRoutedEntry } from "../catalogue/scoped_types.js";

import type { Catalogue } from "./catalogue.js";
import { isFrameFailure } from "./frame_failure.js";
import {
  releaseStandby,
  standbyReports,
  type FrameStandby,
  type FrameStandbyTarget,
} from "./frame_standby_record.js";
import { frameSource } from "./stage_sources.js";
import type { StandbyScreen } from "./standby_owner.js";
import { currentScreen } from "./standby_request.js";

/** What decides whether a frame loads a standby. */
export interface StandbyFrame {
  /** Whether the canvas leaves the frame out. */
  away: boolean;
  catalogue: Catalogue;
  /** Whether the frame mounts its pages through its shell's adapter. */
  enabled: boolean;
  entry: ShellCatalogueRoutedEntry;
  /** The frame registry that mounts the frame's pages. */
  registry: object | undefined;
  scheme: "dark" | "light";
  viewport: "desktop" | "mobile";
}

/**
 * The page that a frame's standby loads for the screen that waits: the
 * page of that screen's view at the frame's viewport and scheme. A frame
 * that the canvas leaves out, a frame of another kind of entry, and a frame
 * that has no match load none. Nor does a frame of another deployment or
 * frame registry than the intent's, also before the owner hears of it.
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
  if (!next || !source) return;
  return {
    key: `${screen.id}:${screen.load}`,
    id: screen.id,
    page: next.path,
    source,
    detailId: screen.detailId,
  };
}

/**
 * The attributes with which `adapter` opens the standby's element, asked
 * once for each standby. The live element that takes the standby keeps them.
 */
export function standbyOpening(
  standby: FrameStandby,
  adapter: FrameAdapter | undefined,
  baseUrl: string | URL | undefined,
): FrameOpening | undefined {
  standby.opening ??= {
    value: adapter?.opening?.(
      new URL(standby.source, baseUrl ?? document.baseURI),
      window.location.origin,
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
  /** Hears of the standby `id` that failed. */
  onFail(id: number): void;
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
  const { adapter, baseUrl, canvas, onFail } = input;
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
        onFail(standby.id);
        changed();
      };
      standby.canvasInput = canvas !== undefined;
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
