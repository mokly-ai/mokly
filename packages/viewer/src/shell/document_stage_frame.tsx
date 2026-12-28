/**
 * The frame of a whole-document page or Markdown document: its scheme and
 * its mount. This module mounts the frame and derives its sources; the
 * canvas's reading frame of `canvas_reading.tsx` shows it.
 */

import { useMemo, useRef } from "react";
import type { RefObject } from "react";

import { currentDocumentPath } from "@mokly/model";

import type { ShellCatalogueRoutedEntry } from "../catalogue/scoped_types.js";
import type { ViewerSelection } from "../host/types.js";
import { documentRoute } from "../navigation/routes.js";

import type { CanvasInputListener } from "./canvas_input.js";
import { useRouteDelivery } from "./data_context.js";
import { framesWait } from "./data_requests.js";
import { useMountedShellFrame } from "./frame_mount_hook.js";
import {
  useOptionalShellFrameRegistry,
  type ShellFrameIdentity,
} from "./frame_registry.js";
import {
  useFrameGeneration,
  useFrameOpening,
  useFrameSource,
  useLoadSource,
} from "./frame_source_hook.js";
import { newFrameElement } from "./frame_standby_record.js";
import { useRetryContent } from "./retry_focus.js";
import { schemeValue } from "./scheme_fallback.js";
import { framePath, unavailableUsage } from "./stage_sources.js";
import { useShellStore } from "./store_context.js";

/** A page or a Markdown document, whose one document stands in a frame. */
export type DocumentEntry = Extract<
  ShellCatalogueRoutedEntry,
  { kind: "page" | "document" }
>;

/**
 * The scheme of a document's shown render: the preview scheme, or Light
 * for a page and for a document without a dark render.
 */
export function documentScheme(
  entry: DocumentEntry,
  colorScheme: ViewerSelection["colorScheme"],
): "dark" | "light" {
  return schemeValue<"dark" | "light">(
    colorScheme,
    "light",
    entry.kind === "document" && entry.colorSchemes.includes("dark")
      ? "dark"
      : undefined,
  );
}

/**
 * Mount a document's frame through its adapter, with the same logical
 * navigation as a view's frame. A reading frame on the canvas passes
 * `onCanvasInput`, which receives its document's canvas input, and
 * `forwardScroll` while it is not the canvas's active frame. While the
 * route's delivery holds the frames, the frame starts no new load.
 */
export function useDocumentFrame(
  entry: DocumentEntry,
  scheme: "dark" | "light",
  fragment: string | undefined,
  stage: RefObject<HTMLDivElement | null> | undefined,
  onCanvasInput?: CanvasInputListener,
  forwardScroll = false,
) {
  const store = useShellStore();
  const registry = useOptionalShellFrameRegistry();
  const wanted = framePath(
    currentDocumentPath(documentRoute(entry.path, scheme)),
    fragment,
  );
  const wantedIdentity = useMemo<ShellFrameIdentity>(
    () => ({ entryPath: entry.path, colorScheme: scheme }),
    [entry.path, scheme],
  );
  // While the route's delivery holds the frames, the frame keeps its
  // document with that document's key and identity.
  const load = useLoadSource(
    {
      documentKey: documentKeyOf(entry, scheme),
      identity: wantedIdentity,
      source: wanted,
    },
    framesWait(useRouteDelivery()),
    registry,
  );
  const source = load?.source;
  const waiting = source !== wanted;
  const element = useRef(newFrameElement(0, undefined)).current;
  const generation = useFrameGeneration(
    source,
    load?.documentKey,
    registry,
    undefined,
    element,
  );
  const opening = useFrameOpening(
    store.interactive ? registry?.adapter : undefined,
    source,
    registry?.baseUrl,
    generation,
  );
  const mounted = useMountedShellFrame({
    element,
    enabled: store.interactive,
    forwardScroll,
    generation,
    identity: load?.identity ?? wantedIdentity,
    layout: { stage },
    onCanvasInput,
    sources:
      entry.kind === "document"
        ? entry.colorSchemes.map((colorScheme) =>
            framePath(
              currentDocumentPath(documentRoute(entry.path, colorScheme)),
              fragment,
            ),
          )
        : [],
    source,
    usage: unavailableUsage,
    waiting,
  });
  const initialSource = useFrameSource(
    mounted.frameRef,
    source,
    registry?.baseUrl,
    Boolean(store.interactive && registry),
    generation,
  );
  useRetryContent(mounted.frameRef, mounted.held);
  return {
    ...mounted,
    generation,
    initialSource: opening?.src ?? initialSource,
    sandbox: opening?.sandbox,
    source,
    target: wanted,
    waiting,
  };
}

/** The document key of a page, or of one scheme's render of a document. */
export function documentKeyOf(
  entry: DocumentEntry,
  scheme: "dark" | "light",
): string | undefined {
  if (entry.kind === "page")
    return entry.documentKey.status === "ready"
      ? entry.documentKey.value
      : undefined;
  if (entry.documentKeys.status === "ready")
    return entry.documentKeys.value.find((key) => key.colorScheme === scheme)
      ?.documentKey;
}
