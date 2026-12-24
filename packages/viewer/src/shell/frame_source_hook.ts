/** Keep a React-owned frame source aligned with the shell's selection. */

import { useEffect, useRef } from "react";
import type { RefObject } from "react";

import type { FrameAdapter, FrameOpening } from "@mokly/frame";

import { resolvedFrameSource } from "./stage_sources.js";

/** The document one frame element shows, and how often it was replaced. */
export interface FrameGeneration {
  source: string | undefined;
  documentKey: string | undefined;
  generation: number;
}

/**
 * The generation of one frame element advances when the document the frame
 * shows keeps its source but its `documentKey` changes, so the shell replaces
 * only that frame's element and loads the new bytes. A source change, such as
 * a scheme swap, keeps the element and the adapter navigates it.
 */
export function nextFrameGeneration(
  current: FrameGeneration,
  source: string | undefined,
  documentKey: string | undefined,
): FrameGeneration {
  if (
    current.source === source &&
    current.documentKey !== undefined &&
    documentKey !== undefined &&
    current.documentKey !== documentKey
  )
    return { source, documentKey, generation: current.generation + 1 };
  if (current.source !== source || current.documentKey !== documentKey)
    return { ...current, source, documentKey };
  return current;
}

/** The element generation of one mounted frame; see `nextFrameGeneration`. */
export function useFrameGeneration(
  source: string | undefined,
  documentKey: string | undefined,
): number {
  const state = useRef<FrameGeneration>({ source, documentKey, generation: 0 });
  state.current = nextFrameGeneration(state.current, source, documentKey);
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
 * The source that a frame may load. While `waits`, such as during a
 * deployment check, the frame starts no new load: it keeps the source that
 * it loads or shows, or it has none yet. Once the wait ends, it loads
 * `source`.
 */
export function useLoadSource(
  source: string | undefined,
  waits: boolean,
): string | undefined {
  const allowed = useRef(waits ? undefined : source);
  if (!waits) allowed.current = source;
  return allowed.current;
}
