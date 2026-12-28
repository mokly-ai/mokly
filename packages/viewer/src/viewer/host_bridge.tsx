/** Public viewer handle and event bridge over the shared shell frame registry. */

import type { MutableRefObject, RefObject } from "react";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";

import { FrameError } from "@mokly/frame/internal";
import { LabelLayer } from "@mokly/ui/highlight-label";

import { viewerFailures } from "../host/failures.js";
import type { MoklyViewerProps, PickEnd, ViewerEvents } from "../host/types.js";
import { useShellComparisonMode } from "../shell/comparison_mode.js";
import {
  useOptionalShellFrameRegistry,
  useOptionalShellInspectionController,
  type ShellFrameSession,
} from "../shell/frame_registry.js";
import { useShellStore } from "../shell/store_context.js";

import { dropHighlight } from "./host_bridge_departed_frames.js";
import { useHostBridgeElementHighlight } from "./host_bridge_element_highlight.js";
import { ViewerElementPick } from "./host_bridge_element_pick.js";
import { useElementHighlightRematch } from "./host_bridge_element_rematch.js";
import { useHostBridgeEvents } from "./host_bridge_events.js";
import { useViewerEvidenceRestoration } from "./host_bridge_evidence.js";
import { registerHostBridgeFailureBarrier } from "./host_bridge_failure.js";
import { useViewerHostHandle } from "./host_bridge_handle.js";
import { useHostBridgeHighlight } from "./host_bridge_highlight.js";
import { useInspectionFailure } from "./host_bridge_inspection_failure.js";
import { useHostBridgeLifecycle } from "./host_bridge_lifecycle.js";
import { ViewerPickClaim } from "./host_bridge_pick_claim.js";
import { ViewerInspectionGeometryOwnership } from "./inspection_geometry_ownership.js";
import {
  ViewerInspectionLayer,
  type ViewerInspectionPresentation,
} from "./inspection_layer.js";
import { Picking } from "./picking.js";
import type { ViewerSource } from "./shown_source.js";
import { useSourceSnapshot } from "./source_snapshot.js";

interface HostBridgeProps {
  callbacks: RefObject<ViewerEvents>;
  failureOwner: object;
  handleRef?: MoklyViewerProps["ref"];
  navigationEnd: MutableRefObject<(() => void) | undefined>;
  replaced(): boolean;
  root: RefObject<HTMLElement | null>;
  source?: ViewerSource;
}

/** Translate registry sessions into the stable public viewer contract. */
export function ViewerHostBridge({
  callbacks,
  failureOwner,
  handleRef,
  navigationEnd,
  replaced,
  root,
  source,
}: HostBridgeProps) {
  const registry = useOptionalShellFrameRegistry();
  const inspection = useOptionalShellInspectionController();
  const mode = useShellComparisonMode();
  const latestMode = useRef(mode);
  latestMode.current = mode;
  const visibleCurrentSessions = useCallback(
    () =>
      latestMode.current === "current"
        ? (inspection?.visibleSessions() ?? [])
        : [],
    [inspection],
  );
  const [elementPick] = useState(() => new ViewerElementPick());
  const [pickClaim] = useState(() => new ViewerPickClaim());
  const geometry = useMemo(
    () => new ViewerInspectionGeometryOwnership(registry),
    [registry],
  );
  const store = useShellStore();
  const latestStore = useRef(store);
  const active = useRef(false);
  const [presentation, setPresentation] = useState<
    ViewerInspectionPresentation | undefined
  >(undefined);
  const presentationRef = useRef(presentation);
  const operation = useRef(0);
  const cancellation = useRef<AbortController | undefined>(undefined);
  const pendingOperation = useRef(0);
  const pendingSessions = useRef<ReadonlySet<ShellFrameSession> | undefined>(
    undefined,
  );
  const pickSessions = useRef<ReadonlySet<ShellFrameSession> | undefined>(
    undefined,
  );
  latestStore.current = store;
  useLayoutEffect(
    () =>
      registerHostBridgeFailureBarrier(failureOwner, async () => {
        if (!registry) return;
        await Promise.allSettled(
          registry.values().map((session) => session.ready),
        );
      }),
    [failureOwner, registry],
  );
  const [report] = useState(() =>
    viewerFailures(
      () => callbacks.current,
      () => active.current,
    ),
  );
  const reportElement = useCallback(
    (error: unknown) => {
      const safe = report(error, "frame");
      return error instanceof FrameError ? error : safe;
    },
    [report],
  );
  const publishPresentation = useCallback(
    (next: ViewerInspectionPresentation | undefined) => {
      presentationRef.current = next;
      setPresentation(next);
    },
    [],
  );
  const picking = useMemo(
    () =>
      new Picking(
        () => callbacks.current,
        () => active.current,
        async (failed) => {
          pickSessions.current = undefined;
          pickClaim.stop();
          const ended = elementPick.stop(failed) ?? inspection?.endPick(failed);
          if (failed) await ended;
          if (failed && geometry.giveBack(publishPresentation)) return;
          geometry.clear();
          publishPresentation(undefined);
        },
        (error, target) =>
          target === "element" ? reportElement(error) : report(error, "frame"),
      ),
    [
      elementPick,
      geometry,
      inspection,
      pickClaim,
      publishPresentation,
      report,
      reportElement,
    ],
  );

  const clearInspection = useCallback(
    (reason?: PickEnd) => {
      const ownsPick = picking.active || picking.activating;
      const owned =
        presentationRef.current !== undefined || pendingOperation.current !== 0;
      operation.current += 1;
      cancellation.current?.abort();
      pendingOperation.current = 0;
      pendingSessions.current = undefined;
      geometry.clear();
      publishPresentation(undefined);
      if (inspection && owned && !ownsPick) void inspection.clear();
      picking.end(reason);
    },
    [geometry, inspection, picking, publishPresentation],
  );
  // A pending call and another owner go on, so their result still shows.
  const clearElementHighlight = useCallback(() => {
    if (inspection && presentationRef.current?.kind === "elements")
      dropHighlight({ geometry, inspection, publish: publishPresentation });
  }, [geometry, inspection, publishPresentation]);
  const failInspection = useInspectionFailure(picking, clearInspection, report);

  const rematchElementHighlight = useElementHighlightRematch({
    active,
    clearElementHighlight,
    inspection,
    presentation: presentationRef,
    publish: publishPresentation,
    registry,
  });

  const { receive, receiveInstance } = useHostBridgeEvents({
    active,
    callbacks,
    clearInspection,
    elementPick,
    geometry,
    inspection,
    picking,
    pickSessions,
    registry,
    report,
    selectedEntryPath: store.state.selection.screenPath,
  });

  const evidenceChanged = useViewerEvidenceRestoration({
    active,
    cancellation,
    elementPick,
    failInspection,
    geometry,
    inspection,
    pendingOperation,
    pendingSessions,
    pickClaim,
    picking,
    pickSessions,
    presentation: presentationRef,
    publish: publishPresentation,
    registry,
  });

  useHostBridgeLifecycle({
    active,
    cancellation,
    clearInspection,
    evidenceChanged,
    failureOwner,
    inspection,
    navigationEnd,
    picking,
    receive,
    registry,
    replaced,
  });
  useSourceSnapshot(source, callbacks, () =>
    picking.end({ reason: "source-change" }),
  );

  const highlightInstances = useHostBridgeHighlight({
    cancellation,
    clearInspection,
    geometry,
    inspection,
    operation,
    pendingOperation,
    pendingSessions,
    picking,
    presentation: presentationRef,
    publishPresentation,
    registry,
    report,
  });

  const highlightElements = useHostBridgeElementHighlight({
    cancellation,
    geometry,
    highlightInstances,
    operation,
    pendingOperation,
    pendingSessions,
    picking,
    publish: publishPresentation,
    registry,
    report: reportElement,
    visibleCurrentSessions,
  });
  useViewerHostHandle({
    cancellation,
    clearInspection,
    elementPick,
    geometry,
    handleRef,
    highlightElements,
    highlightInstances,
    latestStore,
    operation,
    pendingSessions,
    pickClaim,
    picking,
    pickSessions,
    presentation: presentationRef,
    publish: publishPresentation,
    registry,
    report,
    reportElement,
    root,
    visibleCurrentSessions,
  });

  if (!registry) return <LabelLayer />;
  return (
    <ViewerInspectionLayer
      model={store.catalogue.publicModel}
      onError={failInspection}
      onRelisted={rematchElementHighlight}
      onUnavailable={clearElementHighlight}
      onSelect={(session, key, boxes) =>
        receiveInstance(session, key, boxes, "click")
      }
      registry={registry}
      {...(presentation ? { presentation } : {})}
    />
  );
}
