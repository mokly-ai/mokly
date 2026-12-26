/**
 * The mount of a view's frame over the transport adapters: its source, its
 * identity in the shell's registry, and the documents of its view in each
 * scheme. A canvas frame of `canvas_live_frame.tsx` and a use case's step
 * frame of `canvas_use_case_frame.tsx` mount through it.
 */

import { useCallback, useMemo } from "react";
import type { RefObject } from "react";

import type { FrameAdapter } from "@mokly/frame";
import { temporaryPreviewAdapter } from "@mokly/frame/internal";

import type {
  ShellCatalogueRoutedEntry,
  ShellCatalogueView,
} from "../catalogue/scoped_types.js";
import type { GeneratedComponentView } from "../components/views.js";

import type { CanvasInputListener } from "./canvas_input.js";
import { useRouteDelivery } from "./data_context.js";
import { framesWait } from "./data_requests.js";
import { useFrameElements, useLivePaint } from "./frame_elements.js";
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
  useFrameOpening,
  useFrameSource,
  useLoadSource,
} from "./frame_source_hook.js";
import {
  standbyOpening,
  standbyTarget,
  useStandbyMount,
} from "./frame_standby.js";
import { standbyUsable, type FrameStandby } from "./frame_standby_record.js";
import { useRetryContent } from "./retry_focus.js";
import { useCanvasKeys } from "./shell_key_sheet.js";
import {
  frameSource,
  generatedFrameSource,
  generatedUsage,
  resolvedFrameSource,
  shellFrameUsage,
  stageDocumentKey,
  temporaryView,
} from "./stage_sources.js";
import { useStandbyOwner, useStandbyScreen } from "./standby_context.js";
import { screenFamily } from "./standby_request.js";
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
  /**
   * The scheme at which a canvas frame of a screen loads the standby of the
   * screen that waits; absent, the frame loads none.
   */
  standby?: { scheme: "dark" | "light" } | undefined;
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
  const delivery = useRouteDelivery();
  const load = useLoadSource(
    {
      documentKey: stageDocumentKey(view, preview),
      identity: wantedIdentity,
      source: wanted,
      sources: input.sources,
      temporary: temporaryView(preview),
      usage: preview ? generatedUsage(preview) : shellFrameUsage(view?.usage),
    },
    framesWait(delivery),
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
  const mounts = store.interactive && registry;
  const owner = useStandbyOwner();
  const target = standbyTarget(useStandbyScreen(), {
    away: input.away !== undefined,
    catalogue: store.catalogue,
    enabled: Boolean(mounts) && input.standby !== undefined,
    entry,
    registry,
    scheme: input.standby?.scheme ?? "light",
    viewport,
  });
  const { changed, generation, live, picture, standby } = useFrameElements({
    away: input.away !== undefined,
    source,
    wanted,
    documentKey: load?.documentKey,
    owner: registry,
    page,
    refused: delivery?.status === "replaced",
    target,
    family: page ? screenFamily(store.catalogue, page)?.detailId : undefined,
  });
  // The live element of the standby's number takes the standby's page.
  const taken =
    standby?.generation === generation && standby.source === source
      ? standby
      : undefined;
  const opening = useFrameOpening(
    mounts ? (temporary ? previewAdapter : registry.adapter) : undefined,
    source,
    registry?.baseUrl,
    generation,
    standby,
  );
  const canvasKeys = useCanvasKeys();
  useStandbyMount(standby, {
    adapter: mounts ? registry.adapter : undefined,
    baseUrl: registry?.baseUrl,
    canvas: input.onCanvasInput
      ? { canvasKeys, canvasScroll: input.forwardScroll ?? false }
      : undefined,
    onFail: useCallback((id: number) => owner?.end(id), [owner]),
  });
  const mounted = useMountedShellFrame({
    ...(temporary ? { adapter: previewAdapter } : {}),
    element: live,
    enabled: store.interactive,
    generation,
    identity: load?.identity ?? wantedIdentity,
    forwardScroll: input.forwardScroll,
    layout: { away: input.away, stage: input.stage },
    onCanvasInput: input.onCanvasInput,
    onReady: input.onReady,
    sources: load?.sources ?? input.sources,
    source,
    standby: taken,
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
  useLivePaint(live, mounted.status, changed);
  if (source) {
    live.src = opening?.src ?? initialSource;
    live.sandbox = opening?.sandbox;
  }
  // A held frame, one that loads or that Inspect holds, takes no focus yet,
  // so it claims the stage's recovery and takes focus once its page takes
  // input.
  useRetryContent(mounted.frameRef, mounted.held);
  return {
    ...mounted,
    generation,
    initialSource: opening?.src ?? initialSource,
    page,
    picture,
    sandbox: opening?.sandbox,
    source,
    standby: shownStandby(
      standby,
      { generation, page, source },
      mounts ? registry.adapter : undefined,
      registry?.baseUrl,
    ),
    target: wanted,
    waiting,
  };
}

/**
 * The standby's element while it waits behind the live page: before the
 * switch, and after it while the frame waits before it shows the standby's
 * page, such as for a deployment check.
 */
function shownStandby(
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
  const opening = standbyOpening(standby, adapter, baseUrl);
  return {
    generation: standby.generation,
    ref: standby.ref,
    sandbox: opening?.sandbox,
    src: opening?.src ?? resolvedFrameSource(standby.source, baseUrl),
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
