/**
 * The mount of a view's frame over the transport adapters: its source, its
 * identity in the shell's registry, and the documents of its view in each
 * scheme. A canvas frame of `canvas_live_frame.tsx` and a use case's step
 * frame of `canvas_use_case_frame.tsx` mount through it.
 */

import { useMemo } from "react";
import type { RefObject } from "react";

import { temporaryPreviewAdapter } from "@mokly/frame/internal";

import type {
  ShellCatalogueRoutedEntry,
  ShellCatalogueView,
} from "../catalogue/scoped_types.js";
import type { GeneratedComponentView } from "../components/views.js";

import type { CanvasInputListener } from "./canvas_input.js";
import { useRouteDelivery } from "./data_context.js";
import { framesWait } from "./data_requests.js";
import type { FrameAway } from "./frame_layout_context.js";
import {
  useMountedShellFrame,
  type FrameReadyListener,
} from "./frame_mount_hook.js";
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
import { useRetryContent } from "./retry_focus.js";
import {
  frameSource,
  generatedFrameSource,
  generatedUsage,
  shellFrameUsage,
  stageDocumentKey,
  temporaryView,
} from "./stage_sources.js";
import { useShellStore } from "./store_context.js";

/** A screen or a component, whose views stand in frames. */
type ViewEntry = Extract<
  ShellCatalogueRoutedEntry,
  { kind: "component" | "screen" }
>;

/** One frame of a view: what it shows and where it stands. */
export interface ViewFrameInput {
  /** Why the canvas leaves the frame out, if it does. */
  away: FrameAway | undefined;
  entry: ViewEntry;
  fragment?: string | undefined;
  /**
   * Whether the frame's document forwards its plain wheel to the canvas,
   * because the frame is not the canvas's active frame.
   */
  forwardScroll?: boolean | undefined;
  /** Receives the canvas input of the frame's document, on a canvas. */
  onCanvasInput?: CanvasInputListener | undefined;
  /** Hears once for each document that the frame mounts, when it is ready. */
  onReady?: FrameReadyListener | undefined;
  /** A live edit's render, which the frame shows in place of the view. */
  preview: GeneratedComponentView | undefined;
  /** The documents of the frame's view in each scheme, for its adapter. */
  sources: readonly string[];
  /** The stage that clips the frame. */
  stage: RefObject<HTMLDivElement | null> | undefined;
  stepIndex?: number | undefined;
  variantPath?: string | undefined;
  view: ShellCatalogueView | undefined;
  viewport: "desktop" | "mobile";
}

/**
 * Mount the frame of one view through its adapter: its source, its identity
 * in the shell's registry, and its document's state. A temporary render of
 * a live edit mounts through the temporary preview adapter. The source needs
 * only the entry's path, the view's viewport and scheme, and the fragment,
 * so the frame mounts while the entry's detail loads, and the detail then
 * adds its usage to the mounted frame. While the route's delivery holds the
 * frames, the frame starts no new load. A frame with no page of the entry,
 * also one whose page of another entry the switch dropped, is `waiting`,
 * with no `source`.
 */
export function useViewFrame(input: ViewFrameInput) {
  const store = useShellStore();
  const registry = useOptionalShellFrameRegistry();
  const { entry, fragment, preview, stepIndex, variantPath, view, viewport } =
    input;
  const wanted = preview
    ? generatedFrameSource(preview, fragment, stepIndex)
    : frameSource(entry, view, fragment, stepIndex);
  const localPreviewAdapter = useMemo(temporaryPreviewAdapter, []);
  const previewAdapter = registry?.previewAdapter ?? localPreviewAdapter;
  const wantedIdentity = useMemo<ShellFrameIdentity>(
    () => ({
      entryPath: entry.path,
      viewport,
      ...(preview || view
        ? { colorScheme: preview?.colorScheme ?? view!.colorScheme }
        : {}),
      ...(stepIndex === undefined ? {} : { stepIndex }),
      ...(variantPath ? { variantPath } : {}),
    }),
    [entry.path, preview, view, stepIndex, variantPath, viewport],
  );
  // While the route's delivery holds the frames, the frame keeps its
  // document of the same entry with that document's identity and usage.
  const load = useLoadSource(
    {
      documentKey: stageDocumentKey(view, preview),
      identity: wantedIdentity,
      source: wanted,
      sources: input.sources,
      temporary: temporaryView(preview),
      usage: preview ? generatedUsage(preview) : shellFrameUsage(view?.usage),
    },
    framesWait(useRouteDelivery()),
    registry,
  );
  const source = load?.source;
  const temporary = load?.temporary ?? false;
  const waiting = source !== wanted;
  // A screen's page loads in a new element at a switch to another screen.
  const page =
    entry.kind === "screen"
      ? (load?.identity.entryPath ?? entry.path)
      : undefined;
  const generation = useFrameGeneration(
    source,
    load?.documentKey,
    registry,
    page,
  );
  const mounts = store.interactive && registry;
  const opening = useFrameOpening(
    mounts ? (temporary ? previewAdapter : registry.adapter) : undefined,
    source,
    registry?.baseUrl,
    generation,
  );
  const mounted = useMountedShellFrame({
    ...(temporary ? { adapter: previewAdapter } : {}),
    enabled: store.interactive,
    generation,
    identity: load?.identity ?? wantedIdentity,
    forwardScroll: input.forwardScroll,
    layout: { away: input.away, stage: input.stage },
    onCanvasInput: input.onCanvasInput,
    onReady: input.onReady,
    sources: load?.sources ?? input.sources,
    source,
    usage: load?.usage ?? { status: "pending" },
    waiting,
  });
  const initialSource = useFrameSource(
    mounted.frameRef,
    source,
    registry?.baseUrl,
    temporary || Boolean(store.interactive && registry),
    generation,
  );
  // A held frame, one that loads or that Inspect holds, takes no focus yet,
  // so it claims the stage's recovery and takes focus once its page takes
  // input.
  useRetryContent(mounted.frameRef, mounted.held);
  return {
    ...mounted,
    generation,
    initialSource: opening?.src ?? initialSource,
    page,
    sandbox: opening?.sandbox,
    source,
    target: wanted,
    waiting,
  };
}

/**
 * The documents of one viewport's view in each scheme: a live edit's render
 * where one exists, else the saved view.
 */
export function viewSources(
  entry: ViewEntry,
  light: ShellCatalogueView | undefined,
  dark: ShellCatalogueView | undefined,
  previewLight: GeneratedComponentView | undefined,
  previewDark: GeneratedComponentView | undefined,
  fragment: string | undefined,
  stepIndex?: number,
): readonly string[] {
  return [
    previewLight
      ? generatedFrameSource(previewLight, fragment, stepIndex)
      : frameSource(entry, light, fragment, stepIndex),
    previewDark
      ? generatedFrameSource(previewDark, fragment, stepIndex)
      : frameSource(entry, dark, fragment, stepIndex),
  ].filter((value): value is string => value !== undefined);
}
