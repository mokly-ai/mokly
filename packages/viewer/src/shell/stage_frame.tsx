/**
 * The mount of a view's frame over the transport adapters: its source, its
 * identity in the shell's registry, and the documents of its view in each
 * scheme. A canvas frame of `canvas_live_frame.tsx` and a use case's step
 * frame of `canvas_use_case_frame.tsx` mount through it. A frame of a live
 * view runs live under `live_screen_frame.ts` and `live_screen_start.ts`.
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
import { useCanvasLayout } from "./canvas_layout.js";
import { useRouteDelivery } from "./data_context.js";
import { framesWait } from "./data_requests.js";
import { useFrameElements } from "./frame_elements.js";
import type { FrameAway } from "./frame_layout_context.js";
import {
  useMountedShellFrame,
  type FrameReadyListener,
} from "./frame_mount_hook.js";
import { useLivePaint } from "./frame_paint.js";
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
  shownStandby,
  standbyTarget,
  useStandbyMount,
} from "./frame_standby.js";
import { useLiveScreens } from "./live_screen_frame.js";
import { useLiveScreenStart } from "./live_screen_start.js";
import { useRetryContent } from "./retry_focus.js";
import { useCanvasKeys } from "./shell_key_sheet.js";
import {
  frameSource,
  generatedFrameSource,
  generatedUsage,
  shellFrameUsage,
  stageDocumentKey,
  temporaryView,
} from "./stage_sources.js";
import { useStandbyScreen } from "./standby_context.js";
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
  /** Whether the frame's canvas runs live screens: Browse with no compare. */
  liveScreens?: boolean | undefined;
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
  // While the route's delivery holds the frames, or while the shell learns
  // where a live frame mounts, the frame keeps its document of the same
  // entry with that document's identity and usage.
  const delivery = useRouteDelivery();
  const documentKey = stageDocumentKey(view, preview);
  const liveScreens = useLiveScreens();
  const canvasLive = input.liveScreens ?? false;
  const wantedScreen = liveScreens({
    canvas: canvasLive,
    documentKey,
    identity: wantedIdentity,
    source: wanted,
    temporary: temporaryView(preview),
    view,
  });
  const load = useLoadSource(
    {
      documentKey,
      identity: wantedIdentity,
      screen: wantedScreen,
      source: wanted,
      sources: input.sources,
      temporary: temporaryView(preview),
      usage: preview ? generatedUsage(preview) : shellFrameUsage(view?.usage),
    },
    framesWait(delivery) || wantedScreen === "pending",
    registry,
  );
  const screen = typeof load?.screen === "object" ? load.screen : undefined;
  const source = load?.source;
  const temporary = load?.temporary ?? false;
  const waiting = source !== wanted;
  // A screen's page loads in a new element at a switch to another screen.
  const page =
    entry.kind === "screen"
      ? (load?.identity.entryPath ?? entry.path)
      : undefined;
  const mounts = store.interactive && registry;
  const canvas = { ...store.state, wide: useCanvasLayout() };
  const target = standbyTarget(useStandbyScreen(), {
    away: input.away !== undefined,
    canvas,
    catalogue: store.catalogue,
    enabled: Boolean(mounts) && input.standby !== undefined,
    entry,
    registry,
    scheme: input.standby?.scheme ?? "light",
    screen: (next, view, source) =>
      liveScreens({
        canvas: canvasLive,
        documentKey: undefined,
        identity: { entryPath: next, viewport, colorScheme: view.colorScheme },
        source,
        temporary: false,
        view,
      }),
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
    screen: screen?.key,
  });
  // The live element of the standby's number takes the standby's page.
  const taken =
    standby?.generation === generation && standby.source === source
      ? standby
      : undefined;
  const baseUrl = screen ? screen.baseUrl : registry?.baseUrl;
  const opening = useFrameOpening(
    mounts
      ? temporary
        ? previewAdapter
        : (screen?.adapter ?? registry.adapter)
      : undefined,
    source,
    baseUrl,
    generation,
    standby,
    screen !== undefined,
  );
  const behind = shownStandby(
    standby,
    { generation, page, source },
    mounts ? registry.adapter : undefined,
    registry?.baseUrl,
  );
  const canvasKeys = useCanvasKeys();
  const start = useLiveScreenStart({
    onReady: input.onReady,
    screen,
    screens: registry?.liveScreens,
    shown: input.away === undefined,
  });
  // The mount lives while the frame renders the standby or takes it.
  useStandbyMount(behind || taken ? standby : undefined, {
    adapter: mounts ? registry.adapter : undefined,
    baseUrl: registry?.baseUrl,
    canvas: input.onCanvasInput
      ? { canvasKeys, canvasScroll: input.forwardScroll ?? false }
      : undefined,
  });
  const mounted = useMountedShellFrame({
    ...(temporary ? { adapter: previewAdapter } : {}),
    ...(screen && !screen.own ? { adapter: screen.adapter, baseUrl } : {}),
    element: live,
    enabled: store.interactive,
    generation,
    identity: load?.identity ?? wantedIdentity,
    forwardScroll: input.forwardScroll,
    layout: { away: input.away, stage: input.stage },
    onCanvasInput: input.onCanvasInput,
    onEvent: start.onEvent,
    onReady: start.onReady,
    sources: load?.sources ?? input.sources,
    source,
    standby: taken,
    usage: load?.usage ?? { status: "pending" },
    waiting,
  });
  const initialSource = useFrameSource(
    mounted.frameRef,
    source,
    baseUrl,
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
    standby: behind,
    target: wanted,
    waiting,
  };
}
