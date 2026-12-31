/** React lifecycle hook for one adapter-owned consumer frame. */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import type { RefObject } from "react";
import { flushSync } from "react-dom";

import type { FrameEvent } from "@mokly/frame";
import {
  cancelFrameMount,
  watchSameOriginRemount,
} from "@mokly/frame/internal";

import { sameJsonValue } from "../catalogue/json_values.js";

import { isCanvasInput, updateCanvasSettings } from "./canvas_input.js";
import { runCleanup } from "./cleanup.js";
import { isFrameFailure, rejectedVersion } from "./frame_failure.js";
import { useFrameHold } from "./frame_inspect_state.js";
import { disposeSession } from "./frame_mount_cleanup.js";
import type { MountedFrameInput } from "./frame_mount_types.js";
import { mountedFrameReadiness } from "./frame_readiness.js";
import {
  sameFrameIdentity,
  useOptionalShellFrameRegistry,
} from "./frame_registry.js";
import {
  adoptUsage,
  finishMountedUsage,
  type ActiveSession,
  type ShellFrameStatus,
} from "./frame_session_usage.js";
import { startPageLoad, takeStandby } from "./frame_standby_record.js";
import { useHostCleanupMark } from "./host_cleanup.js";
import { useCanvasKeys } from "./shell_key_sheet.js";

export type { FrameReadyListener } from "./frame_mount_types.js";

/**
 * Mount one frame and adopt evidence without replacing its DOM element.
 * `retry` mounts the same element again, such as after a failed load.
 */
export function useMountedShellFrame(input: MountedFrameInput): {
  frameRef: RefObject<HTMLIFrameElement | null>;
  /** Whether the frame's page takes no input, as `useFrameHold` says. */
  held: boolean;
  retry(): void;
  /** Scroll the mounted document by a distance in CSS pixels. */
  scrollBy(deltaY: number): void;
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
  const canvasScroll = input.forwardScroll ?? false;
  const canvasKeys = useCanvasKeys();
  const canvasSettings = useRef({ canvasScroll, canvasKeys });
  const latestReady = useRef(input.onReady);
  const latestLayout = useRef(input.layout);
  const latestSources = useRef(input.sources);
  latestLayout.current = input.layout;
  latestSources.current = input.sources;
  const latestIdentity = useRef(input.identity);
  const latestUsage = useRef(input.usage);
  const latestElement = useRef(input.element);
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
  latestElement.current = input.element;

  // The source and the element whose load `status` reports. Until the mount
  // of a new source or a new element starts, such as at a switch between two
  // screens or at a new document key, the frame reports `loading`, so no
  // render counts the old page for the new element.
  const [statusSource, setStatusSource] = useState(input.source);
  const [statusGeneration, setStatusGeneration] = useState(input.generation);

  useLayoutEffect(() => {
    const element = frameRef.current;
    setStatusSource(input.source);
    setStatusGeneration(input.generation);
    if (!registry || !input.enabled || !input.source || !element) {
      setStatus(input.source ? "ready" : "unavailable");
      return;
    }
    // A standby that the element loaded before the switch gives its mount,
    // its signal and its receiver to the session.
    const standby = takeStandby(input.standby, element, input.source);
    // Any other mount is a new load of the element's page.
    const record = standby ? undefined : latestElement.current;
    const endLoad = record && startPageLoad(record, element);
    const controller = standby?.controller ?? new AbortController();
    const watchController = new AbortController();
    const readiness = mountedFrameReadiness();
    const session: ActiveSession = {
      appliedUsageRevision: 0,
      controller,
      element,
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
      usage: standby?.usage ?? latestUsage.current,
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
        session.failed = true;
        session.status = "error";
        setStatus("error");
        registry.changed();
      }
      registry.emit(session, event);
      latestEvent.current?.(event);
    };
    if (standby) standby.forward = receive;
    const url = new URL(
      input.source,
      input.baseUrl ?? registry.baseUrl ?? element.ownerDocument.baseURI,
    );
    let mountedUsageRevision = session.usageRevision;
    let mountedSettings = standby?.settings ?? canvasSettings.current;
    let ended = false;
    const endSession = () => {
      if (ended) return;
      ended = true;
      disposeSession(registry, session, active, hostMark);
      if (canvasInput) latestCanvas.current?.({ type: "canvas-blur" }, element);
    };
    const mounting =
      standby?.mount ??
      Promise.resolve().then(() => {
        mountedUsageRevision = session.usageRevision;
        mountedSettings = canvasSettings.current;
        return (input.adapter ?? registry.adapter).mount(element, {
          ...(canvasInput ? { canvasInput: true, ...mountedSettings } : {}),
          onEvent: receive,
          signal: controller.signal,
          url,
          usage: session.usage,
        });
      });
    void mounting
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
          (code) => {
            // The failed session of a timeout stays until the next load.
            if (code === "timeout") return;
            if (session.status === "loading") setStatus("ready");
            endSession();
          },
          // Firefox can drop the task of a render that React scheduled as a
          // kept page left. A synchronous render needs no such task.
          () => flushSync(replace),
        );
        if (canvasInput)
          updateCanvasSettings(
            mounted,
            mountedSettings,
            canvasSettings.current,
          );
        session.appliedUsageRevision = mountedUsageRevision;
        session.unsubscribe = mounted.subscribe(standby?.receiver ?? receive);
        registry.changed();
        await finishMountedUsage(registry, session, replace, () => {
          session.initializing = false;
          readiness.resolve(mounted);
          if (
            !controller.signal.aborted &&
            active.current === session &&
            !session.failed
          ) {
            session.status = "ready";
            endLoad?.();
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
    input.generation,
    input.source,
    registry,
    replacement,
  ]);

  useLayoutEffect(() => {
    const previous = canvasSettings.current;
    canvasSettings.current = { canvasScroll, canvasKeys };
    const mounted = active.current?.mounted;
    if (mounted && latestCanvas.current)
      updateCanvasSettings(mounted, previous, canvasSettings.current);
  }, [canvasKeys, canvasScroll]);

  useEffect(() => {
    const session = active.current;
    if (!session) return;
    if (input.sources) session.sources = input.sources;
    const layout = input.layout;
    const layoutChanged = layout?.stage !== session.layout?.stage;
    const awayChanged = layout?.away !== session.layout?.away;
    if (layout) session.layout = layout;
    if (
      layoutChanged ||
      awayChanged ||
      !sameFrameIdentity(session.identity, input.identity)
    ) {
      session.identity = input.identity;
      registry?.changed();
      if (layoutChanged) registry?.refreshGeometry();
    }
    if (registry && !sameJsonValue(session.usage, input.usage))
      void adoptUsage(registry, session, input.usage, replace, setStatus);
  }, [input.identity, input.layout, input.sources, input.usage, registry]);

  const shownStatus =
    statusSource === input.source &&
    statusGeneration === input.generation &&
    !input.waiting
      ? status
      : "loading";
  const held = useFrameHold(registry, active, input, shownStatus);
  // The frame loads again from the press on, so no commit shows the failure.
  const retry = useCallback(() => {
    setStatus("loading");
    replace();
  }, []);
  const scrollBy = useCallback((deltaY: number) => {
    void active.current?.mounted?.scrollBy?.(deltaY).catch(() => {});
  }, []);
  return { frameRef, held, retry, scrollBy, status: shownStatus };
}
