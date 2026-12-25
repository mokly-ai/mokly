/** Keep a React-owned frame source aligned with the shell's selection. */

import { useEffect, useRef } from "react";
import type { RefObject } from "react";

import type { FrameAdapter, FrameOpening } from "@mokly/frame";

import { resolvedFrameSource } from "./stage_sources.js";

/** The document one frame element shows, and how often it was replaced. */
export interface FrameGeneration {
  source: string | undefined;
  documentKey: string | undefined;
  /** The entry whose document the element loads, when the caller names it. */
  entry?: string | undefined;
  generation: number;
}

/** What decides whether a switch to another entry replaces the element. */
export interface FrameRenewal {
  /** The entry whose document the frame loads. */
  entry: string;
  /**
   * Whether the frame's adapter cannot tell which document a load brought,
   * as an adapter of another origin, which opens the element, cannot.
   */
  unverified: boolean;
  /** Whether the route came from Back or Forward. */
  traversal: boolean;
  /** Whether the frame's last load ended: its page is ready or failed. */
  settled: boolean;
}

/**
 * The generation of one frame element advances when the document the frame
 * shows keeps its source but its `documentKey` changes, so the shell replaces
 * only that frame's element and loads the new bytes. A source change, such as
 * a scheme swap or a switch to another screen, keeps the element and the
 * adapter navigates it.
 *
 * One case replaces the element at a switch to another entry: an adapter
 * that cannot check its document, while a second navigation of the element
 * can still run. That is at Back and Forward, when the browser can restore
 * an earlier document in the frame, and while the frame's last load has not
 * ended. A load of that other document would answer as the new page, so the
 * frame starts empty in a new element. A same-origin adapter checks each
 * load and keeps the element.
 */
export function nextFrameGeneration(
  current: FrameGeneration,
  source: string | undefined,
  documentKey: string | undefined,
  renewal?: FrameRenewal,
): FrameGeneration {
  const entry = renewal?.entry ?? current.entry;
  const next = (generation: number): FrameGeneration => ({
    ...current,
    source,
    documentKey,
    ...(entry === undefined ? {} : { entry }),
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
    renewal?.unverified &&
    (renewal.traversal || !renewal.settled) &&
    current.source !== undefined &&
    source !== undefined &&
    current.source !== source &&
    current.entry !== undefined &&
    current.entry !== renewal.entry
  )
    return next(current.generation + 1);
  if (
    current.source !== source ||
    current.documentKey !== documentKey ||
    current.entry !== entry
  )
    return next(current.generation);
  return current;
}

/** The element generation of one mounted frame; see `nextFrameGeneration`. */
export function useFrameGeneration(
  source: string | undefined,
  documentKey: string | undefined,
  renewal?: FrameRenewal,
): number {
  const state = useRef<FrameGeneration>({
    source,
    documentKey,
    entry: renewal?.entry,
    generation: 0,
  });
  state.current = nextFrameGeneration(
    state.current,
    source,
    documentKey,
    renewal,
  );
  return state.current.generation;
}

/**
 * The attributes with which `adapter` opens the frame's element, so that the
 * element's first navigation is the navigation of its mount. They stay as
 * they are for the life of the element, because a new `src` would navigate it.
 */
export function useFrameOpening(
  adapter: FrameAdapter | undefined,
  source: string | undefined,
  baseUrl: string | URL | undefined,
  generation: number,
): FrameOpening | undefined {
  const element = useRef<{
    generation: number;
    opening: FrameOpening | undefined;
  }>(undefined);
  // A frame without a source has no element.
  if (!source) element.current = undefined;
  else if (element.current?.generation !== generation)
    element.current = {
      generation,
      opening: adapter?.opening?.(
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
 * such as during a deployment check, the frame starts no new load: it keeps
 * what it loads or shows, with the identity and the usage of that document,
 * so nothing of the next entry reaches the earlier document, or it has
 * nothing yet. Once the wait ends, it loads `load`.
 */
export function useLoadSource<Load>(
  load: Load,
  waits: boolean,
): Load | undefined {
  const allowed = useRef(waits ? undefined : load);
  if (!waits) allowed.current = load;
  return allowed.current;
}
