/** Public viewer handle and event bridge over the shared shell frame registry. */

import type { MutableRefObject, RefObject } from "react";
import {
  useCallback,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";

import { LabelLayer } from "@mokly/ui/highlight-label";

import { viewerFailures } from "../host/failures.js";
import type {
  MoklyViewerHandle,
  MoklyViewerProps,
  PickEnd,
} from "../host/types.js";
import {
  useOptionalShellFrameRegistry,
  useOptionalShellInspectionController,
  type ShellFrameSession,
} from "../shell/frame_registry.js";
import { panelTabOf } from "../shell/host_tab.js";
import { useShellStore } from "../shell/store_context.js";

import { useHostBridgeEvents } from "./host_bridge_events.js";
import { useViewerEvidenceRestoration } from "./host_bridge_evidence.js";
import { registerHostBridgeFailureBarrier } from "./host_bridge_failure.js";
import { useHostBridgeHighlight } from "./host_bridge_highlight.js";
import { useHostBridgeLifecycle } from "./host_bridge_lifecycle.js";
import { usePanelShownReport } from "./host_bridge_panel.js";
import { activateViewerPick } from "./host_bridge_pick.js";
import { ViewerInspectionGeometryOwnership } from "./inspection_geometry_ownership.js";
import {
  ViewerInspectionLayer,
  type ViewerInspectionPresentation,
} from "./inspection_layer.js";
import { Picking } from "./picking.js";

interface HostBridgeProps {
  callbacks: MutableRefObject<MoklyViewerProps>;
  failureOwner: object;
  handleRef: MoklyViewerProps["ref"];
  navigationEnd: MutableRefObject<(() => void) | undefined>;
  /** Tells the mounted viewer whether the right panel shows. */
  onPanelShown(shown: boolean): void;
  replaced(): boolean;
  root: RefObject<HTMLElement | null>;
}

/** Translate registry sessions into the stable public viewer contract. */
export function ViewerHostBridge({
  callbacks,
  failureOwner,
  handleRef,
  navigationEnd,
  onPanelShown,
  replaced,
  root,
}: HostBridgeProps) {
  const registry = useOptionalShellFrameRegistry();
  const inspection = useOptionalShellInspectionController();
  const geometry = useMemo(
    () => new ViewerInspectionGeometryOwnership(registry),
    [registry],
  );
  const store = useShellStore();
  const latestStore = useRef(store);
  usePanelShownReport(onPanelShown);
  const active = useRef(false);
  const [presentation, setPresentation] = useState<
    ViewerInspectionPresentation | undefined
  >(undefined);
  const presentationRef = useRef(presentation);
  const operation = useRef(0);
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
  const reportFrameError = useCallback(
    (error: unknown) => {
      report(error, "frame");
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
        () => {
          pendingSessions.current = undefined;
          pickSessions.current = undefined;
          inspection?.cancelPick();
          geometry.clear();
          publishPresentation(undefined);
        },
        (error) => report(error, "frame"),
      ),
    [geometry, inspection, publishPresentation, report],
  );

  const clearInspection = useCallback(
    (reason?: PickEnd) => {
      const owned =
        presentationRef.current !== undefined ||
        pendingOperation.current !== 0 ||
        picking.active ||
        picking.activating;
      operation.current += 1;
      pendingOperation.current = 0;
      pendingSessions.current = undefined;
      geometry.clear();
      picking.end(reason);
      publishPresentation(undefined);
      if (inspection && owned)
        void inspection.highlightInstances([]).catch(() => undefined);
    },
    [geometry, inspection, picking, publishPresentation],
  );

  const { receive, receiveInstance } = useHostBridgeEvents({
    callbacks,
    clearInspection,
    geometry,
    inspection,
    picking,
    pickSessions,
    report,
    selectedEntryPath: store.state.selection.screenPath,
  });

  const evidenceChanged = useViewerEvidenceRestoration({
    active,
    clearInspection,
    geometry,
    inspection,
    operation,
    pendingOperation,
    pendingSessions,
    picking,
    pickSessions,
    presentation: presentationRef,
    registry,
  });

  useHostBridgeLifecycle({
    active,
    clearInspection,
    evidenceChanged,
    failureOwner,
    inspection,
    navigationEnd,
    picking,
    receive,
    registry,
    replaced,
    root,
  });

  const highlightInstances = useHostBridgeHighlight({
    clearInspection,
    geometry,
    inspection,
    operation,
    pendingOperation,
    pendingSessions,
    publishPresentation,
    registry,
    report,
  });

  useImperativeHandle(
    handleRef,
    (): MoklyViewerHandle => ({
      select(selection) {
        try {
          flushSync(() => latestStore.current.select(selection));
        } catch (error) {
          throw report(error, "selection");
        }
      },
      highlightInstance: (instance) =>
        highlightInstances(instance ? [instance] : []),
      highlightInstances,
      async scrollToInstance(instance) {
        if (!inspection) throw new Error("The viewer is not ready.");
        try {
          await inspection.scrollToInstance(instance);
        } catch (error) {
          throw report(error, "frame");
        }
      },
      startPick: () =>
        picking.start((current) =>
          activateViewerPick({
            current,
            geometry,
            inspection,
            pendingSessions,
            pickSessions,
            publish: publishPresentation,
            registry,
            root,
          }),
        ),
      cancelPick: () => {
        if (picking.active || picking.activating)
          clearInspection({ reason: "cancelled" });
      },
      showPanel(tab) {
        flushSync(() => latestStore.current.showPanel(panelTabOf(tab)));
      },
    }),
    [
      handleRef,
      highlightInstances,
      clearInspection,
      geometry,
      inspection,
      picking,
      publishPresentation,
      report,
      root,
    ],
  );

  if (!registry) return <LabelLayer />;
  return (
    <ViewerInspectionLayer
      model={store.catalogue.publicModel}
      onError={reportFrameError}
      onSelect={(session, key, boxes) =>
        receiveInstance(session, key, boxes, "click")
      }
      registry={registry}
      {...(presentation ? { presentation } : {})}
    />
  );
}
