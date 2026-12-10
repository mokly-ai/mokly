/** React lifecycle hook for one adapter-owned consumer frame. */

import {
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import type { RefObject } from "react";

import type { FrameAdapter, FrameEvent, MountedFrame } from "@mokly/frame";
import {
  cancelFrameMount,
  watchSameOriginRemount,
} from "@mokly/frame/internal";
import type { CatalogueUsage } from "@mokly/model";

import { sameJsonValue } from "../catalogue/json_values.js";

import { isCanvasInput, type CanvasInputListener } from "./canvas_input.js";
import { runCleanup } from "./cleanup.js";
import type { FrameElementMapIdentity } from "./frame_element_cache.js";
import { isFrameFailure, rejectedVersion } from "./frame_failure.js";
import { useFrameHold } from "./frame_inspect_state.js";
import type { FrameLayout } from "./frame_layout_context.js";
import { disposeSession } from "./frame_mount_cleanup.js";
import { mountedFrameReadiness } from "./frame_readiness.js";
import {
  type ShellFrameIdentity,
  useOptionalShellFrameRegistry,
} from "./frame_registry.js";
import {
  adoptUsage,
  finishMountedUsage,
  type ActiveSession,
  type ShellFrameStatus,
} from "./frame_session_usage.js";
import { useHostCleanupMark } from "./host_cleanup.js";

interface MountedFrameInput {
  adapter?: FrameAdapter;
  enabled: boolean;
  elementMapIdentity?: FrameElementMapIdentity | undefined;
  /** Advances when the frame element is replaced to load changed bytes. */
  generation?: number;
  identity: ShellFrameIdentity;
  layout?: FrameLayout;
  sources?: readonly string[];
  /**
   * Receives the canvas input that the frame's document forwards, with the
   * frame element. With it, each mount asks its adapter for canvas input,
   * and no other listener receives that input. When the hook disposes of or
   * replaces the mount, the listener hears `canvas-blur`, so the frame's
   * focus state ends with its document: disposal itself sends nothing.
   */
  onCanvasInput?: CanvasInputListener | undefined;
  /**
   * With `onCanvasInput`, whether the frame's document forwards its plain
   * wheel to the canvas in place of its own scroll, because the frame is
   * not the canvas's active frame. A change reaches the mounted document.
   */
  forwardScroll?: boolean | undefined;
  onEvent?(event: FrameEvent): void;
  /**
   * Hears once for each document that the frame mounts, when the document's
   * session is ready. `signal` aborts when that session ends, such as when
   * the frame loads another document. The listener must not throw.
   */
  onReady?: FrameReadyListener | undefined;
  source: string | undefined;
  usage: CatalogueUsage;
}

/** Hears of a mounted document whose session is ready. */
export type FrameReadyListener = (
  mounted: MountedFrame,
  signal: AbortSignal,
) => void;

/**
 * Mount one frame and adopt evidence without replacing its DOM element.
 * `retry` mounts the same element again, such as after a failed load.
 */
export function useMountedShellFrame(input: MountedFrameInput): {
  frameRef: RefObject<HTMLIFrameElement | null>;
  /**
   * The hold: whether the frame's page takes no input, while Inspect keeps
   * it from input or while a frame with `onCanvasInput` mounts.
   */
  held: boolean;
  retry(): void;
  status: ShellFrameStatus;
} {
  const registry = useOptionalShellFrameRegistry();
  // A frame with its own adapter, such as a temporary preview, runs viewer code.
  const rootMark = useHostCleanupMark();
  const hostMark = input.adapter ? undefined : rootMark;
  const frameRef = useRef<HTMLIFrameElement>(null);
  const active = useRef<ActiveSession | undefined>(undefined);
  const latestEvent = useRef(input.onEvent);
  const latestCanvas = useRef(input.onCanvasInput);
  const forwardScroll = input.forwardScroll ?? false;
  const latestScroll = useRef(forwardScroll);
  latestScroll.current = forwardScroll;
  const latestReady = useRef(input.onReady);
  const latestLayout = useRef(input.layout);
  const latestSources = useRef(input.sources);
  latestLayout.current = input.layout;
  latestSources.current = input.sources;
  const latestIdentity = useRef(input.identity);
  const latestUsage = useRef(input.usage);
  const [replacement, replace] = useReducer((value: number) => value + 1, 0);
  const [status, setStatus] = useState<ShellFrameStatus>(() =>
    input.enabled && input.source
      ? "loading"
      : input.source
        ? "ready"
        : "unavailable",
  );
  latestEvent.current = input.onEvent;
  latestCanvas.current = input.onCanvasInput;
  latestReady.current = input.onReady;
  latestIdentity.current = input.identity;
  latestUsage.current = input.usage;

  useLayoutEffect(() => {
    const element = frameRef.current;
    if (!registry || !input.enabled || !input.source || !element) {
      setStatus(input.source ? "ready" : "unavailable");
      return;
    }
    const controller = new AbortController();
    const watchController = new AbortController();
    const readiness = mountedFrameReadiness();
    const session: ActiveSession = {
      appliedUsageRevision: 0,
      controller,
      element,
      ...(input.elementMapIdentity
        ? { elementMapIdentity: input.elementMapIdentity }
        : {}),
      generation: registry.nextGeneration(),
      identity: latestIdentity.current,
      ...(latestLayout.current ? { layout: latestLayout.current } : {}),
      ...(latestSources.current ? { sources: latestSources.current } : {}),
      initializing: true,
      ready: readiness.promise,
      rejectReady: readiness.reject,
      source: input.source,
      status: "loading",
      updates: Promise.resolve(),
      usage: latestUsage.current,
      usageRevision: 0,
    };
    void session.ready.catch(() => undefined);
    active.current = session;
    registry.add(session);
    setStatus("loading");
    const canvasInput = latestCanvas.current !== undefined;
    const receive = (event: FrameEvent) => {
      if (controller.signal.aborted) return;
      if (isCanvasInput(event)) {
        latestCanvas.current?.(event, element);
        return;
      }
      if (
        event.type === "error" &&
        isFrameFailure(event.code, session.status === "loading")
      ) {
        session.status = "error";
        setStatus("error");
        registry.changed();
      }
      registry.emit(session, event);
      latestEvent.current?.(event);
    };
    const url = new URL(
      input.source,
      registry.baseUrl ?? element.ownerDocument.baseURI,
    );
    let mountedUsageRevision = session.usageRevision;
    let mountedScroll = latestScroll.current;
    let ended = false;
    const endSession = () => {
      if (ended) return;
      ended = true;
      disposeSession(registry, session, active, hostMark);
      if (canvasInput) latestCanvas.current?.({ type: "canvas-blur" }, element);
    };
    void Promise.resolve()
      .then(() => {
        mountedUsageRevision = session.usageRevision;
        mountedScroll = latestScroll.current;
        return (input.adapter ?? registry.adapter).mount(element, {
          ...(canvasInput
            ? { canvasInput: true, canvasScroll: mountedScroll }
            : {}),
          onEvent: receive,
          signal: controller.signal,
          url,
          usage: session.usage,
        });
      })
      .then(async (mounted) => {
        if (controller.signal.aborted || active.current !== session) {
          runCleanup([
            () => mounted.dispose(),
            () => cancelFrameMount(element),
          ]);
          return;
        }
        session.mounted = mounted;
        watchSameOriginRemount(
          element,
          url,
          watchController.signal,
          endSession,
          replace,
        );
        // The frame became active, or stopped being active, while it mounted.
        if (canvasInput && latestScroll.current !== mountedScroll)
          void mounted.canvasScroll?.(latestScroll.current).catch(() => {});
        session.appliedUsageRevision = mountedUsageRevision;
        session.unsubscribe = mounted.subscribe(receive);
        registry.changed();
        await finishMountedUsage(registry, session, replace, () => {
          session.initializing = false;
          readiness.resolve(mounted);
          if (!controller.signal.aborted && active.current === session) {
            session.status = "ready";
            setStatus("ready");
            registry.changed();
            latestReady.current?.(mounted, controller.signal);
          }
        });
      })
      .catch((error: unknown) => {
        readiness.reject(error);
        if (!controller.signal.aborted && active.current === session) {
          session.status = "error";
          setStatus(rejectedVersion(error) ? "outdated" : "error");
          registry.changed();
        }
      });
    return () => {
      watchController.abort();
      endSession();
    };
  }, [
    hostMark,
    input.adapter,
    input.enabled,
    input.elementMapIdentity,
    input.generation,
    input.source,
    registry,
    replacement,
  ]);

  useEffect(() => {
    const mounted = active.current?.mounted;
    if (mounted && latestCanvas.current)
      void mounted.canvasScroll?.(forwardScroll).catch(() => {});
  }, [forwardScroll]);

  useEffect(() => {
    const session = active.current;
    if (!session) return;
    if (input.sources) session.sources = input.sources;
    const layout = input.layout;
    const layoutChanged = layout?.stage !== session.layout?.stage;
    if (layout) session.layout = layout;
    if (layoutChanged || !sameFrameIdentity(session.identity, input.identity)) {
      session.identity = input.identity;
      registry?.changed();
      if (layoutChanged) registry?.refreshGeometry();
    }
    if (registry && !sameJsonValue(session.usage, input.usage))
      void adoptUsage(registry, session, input.usage, replace, setStatus);
  }, [input.identity, input.layout, input.sources, input.usage, registry]);

  const held = useFrameHold(registry, active, input, status);
  return { frameRef, held, retry: replace, status };
}

function sameFrameIdentity(
  current: ShellFrameIdentity,
  next: ShellFrameIdentity,
): boolean {
  return (
    current.colorScheme === next.colorScheme &&
    current.entryPath === next.entryPath &&
    current.stepIndex === next.stepIndex &&
    current.variantPath === next.variantPath &&
    current.viewport === next.viewport
  );
}
