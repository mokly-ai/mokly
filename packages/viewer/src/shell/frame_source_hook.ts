/** Keep a React-owned frame source aligned with the shell's selection. */

import { useEffect, useRef } from "react";
import type { RefObject } from "react";

import type { FrameAdapter, FrameOpening } from "@mokly/frame";

import {
  opensFirstPage,
  type FrameElement,
  type FrameStandby,
} from "./frame_standby_record.js";
import { resolvedFrameSource } from "./stage_sources.js";

/** The document one frame element shows, and how often it was replaced. */
export interface FrameGeneration {
  source: string | undefined;
  documentKey: string | undefined;
  /** The screen whose page the element loads, when the caller names one. */
  page?: string | undefined;
  generation: number;
}

/**
 * The generation of one frame element advances when the document the frame
 * shows keeps its source but its `documentKey` changes, so the shell replaces
 * only that frame's element and loads the new bytes. It also advances at a
 * switch to another screen's `page` while the frame has an element, also
 * when the next source is not known yet, such as during a deployment check.
 * The new page then loads in a new element behind the old one, under
 * `frame_elements.ts`, and its first source keeps that generation. Another
 * source of the same page, such as a scheme swap, keeps the element and the
 * adapter navigates it, unless the element is `opening`: a cross-origin
 * element that still loads its first page. A second navigation of such an
 * element gives two loads, and the mount can take the first one as its own.
 * An element that has shown a page keeps it in view, so it never gives way.
 */
export function nextFrameGeneration(
  current: FrameGeneration,
  source: string | undefined,
  documentKey: string | undefined,
  page?: string,
  opening = false,
): FrameGeneration {
  const next = (generation: number): FrameGeneration => ({
    source,
    documentKey,
    ...(page === undefined ? {} : { page }),
    generation,
  });
  if (
    current.source === source &&
    current.documentKey !== undefined &&
    documentKey !== undefined &&
    current.documentKey !== documentKey
  )
    return next(current.generation + 1);
  if (
    current.source !== undefined &&
    ((current.page !== undefined &&
      page !== undefined &&
      current.page !== page) ||
      (opening && source !== undefined && current.source !== source))
  )
    return next(current.generation + 1);
  if (
    current.source !== source ||
    current.documentKey !== documentKey ||
    current.page !== page
  )
    return next(current.generation);
  return current;
}

/**
 * The element generation of one mounted frame; see `nextFrameGeneration`.
 * Another `owner`, the frame registry of another source, also advances it,
 * so the frame opens a new element on the new source's origin. `element` is
 * the record of the frame's element.
 */
export function useFrameGeneration(
  source: string | undefined,
  documentKey: string | undefined,
  owner?: object,
  page?: string,
  element?: FrameElement,
): number {
  const state = useRef<FrameGeneration & { owner?: object | undefined }>({
    source,
    documentKey,
    ...(page === undefined ? {} : { page }),
    generation: 0,
    owner,
  });
  const held = state.current;
  const next = nextFrameGeneration(
    held,
    source,
    documentKey,
    page,
    opensFirstPage(element),
  );
  state.current =
    held.owner === owner
      ? { ...next, owner }
      : { ...next, generation: held.generation + 1, owner };
  return state.current.generation;
}

/**
 * The attributes with which `adapter` opens the frame's element, so that the
 * element's first navigation is the navigation of its mount. They stay as
 * they are for the life of the element, because a new `src` would navigate it.
 * The element of a `standby` keeps the attributes with which it opened.
 */
export function useFrameOpening(
  adapter: FrameAdapter | undefined,
  source: string | undefined,
  baseUrl: string | URL | undefined,
  generation: number,
  standby?: Pick<FrameStandby, "generation" | "opening">,
): FrameOpening | undefined {
  const element = useRef<{
    generation: number;
    opening: FrameOpening | undefined;
  }>(undefined);
  const opened =
    standby?.generation === generation ? standby.opening : undefined;
  // A frame without a source has no element.
  if (!source) element.current = undefined;
  else if (element.current?.generation !== generation)
    element.current = {
      generation,
      opening: opened
        ? opened.value
        : adapter?.opening?.(
            new URL(source, baseUrl ?? document.baseURI),
            window.location.origin,
          ),
    };
  return element.current?.opening;
}

/** Keep the initial source stable; adapters own navigation once mounted. */
export function useFrameSource(
  frameRef: RefObject<HTMLIFrameElement | null>,
  source: string | undefined,
  baseUrl: string | URL | undefined,
  adapterOwned = false,
  generation = 0,
): string | undefined {
  const initial = useRef<{ generation: number; source: string | undefined }>(
    undefined,
  );
  // A frame without a source has no element, so its first source opens it.
  if (
    initial.current?.generation !== generation ||
    initial.current.source === undefined
  )
    initial.current = {
      generation,
      source: resolvedFrameSource(source, baseUrl),
    };
  useEffect(() => {
    const frame = frameRef.current;
    const resolved = resolvedFrameSource(
      source,
      baseUrl ?? frame?.ownerDocument.baseURI,
    );
    if (!frame || !resolved) return;
    if (adapterOwned) return;
    const current = frame.getAttribute("src");
    const currentUrl = current
      ? new URL(current, frame.ownerDocument.baseURI).href
      : undefined;
    const nextUrl = new URL(resolved, frame.ownerDocument.baseURI).href;
    if (currentUrl !== nextUrl) frame.setAttribute("src", resolved);
  }, [adapterOwned, baseUrl, frameRef, source, generation]);
  return initial.current.source;
}

/**
 * What a frame may load: its source with what goes with that source, such
 * as the document's key, the frame's identity and its usage. While `waits`,
 * such as during a deployment check, the frame starts no new load. It keeps
 * what it loads or shows of the same entry, with the identity and the usage
 * of that document, so nothing of the next entry reaches the earlier
 * document. It drops a load of another entry, so that document's session
 * ends at the switch, as at a switch with no wait, and it has nothing to
 * load until the wait ends. It also drops a load of another `owner`, the
 * frame registry of another source, whose document the new source would open
 * before its wait ends. Once the wait ends, it loads `load`.
 */
export function useLoadSource<Load extends { identity: { entryPath: string } }>(
  load: Load,
  waits: boolean,
  owner?: object,
): Load | undefined {
  const allowed = useRef({ load: waits ? undefined : load, owner });
  if (!waits) allowed.current = { load, owner };
  else if (
    allowed.current.owner !== owner ||
    allowed.current.load?.identity.entryPath !== load.identity.entryPath
  )
    allowed.current = { load: undefined, owner };
  return allowed.current.load;
}
