import {
  useContext,
  useImperativeHandle,
  type MutableRefObject,
  type RefObject,
} from "react";
import { flushSync } from "react-dom";

import { FrameError } from "@mokly/frame/internal";

import type { viewerFailures } from "../host/failures.js";
import type {
  MoklyViewerHandle,
  MoklyViewerProps,
  PickEnd,
} from "../host/types.js";
import { inCompactLayout } from "../shell/canvas_layout.js";
import { HostThrew } from "../shell/catalogue_boundary.js";
import { FrameChooserContext } from "../shell/frame_chooser.js";
import { scrollToFrameElement } from "../shell/frame_element_inspection.js";
import type { ShellInspectionController } from "../shell/frame_inspection_controller.js";
import type { ShellInspectionClaim } from "../shell/frame_inspection_types.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "../shell/frame_registry.js";
import { HostHandleRef } from "../shell/host_content.js";
import { scrollToInstanceForHost } from "../shell/host_instance_scrolls.js";
import { StagePresenceContext } from "../shell/stage_presence.js";
import type { useShellStore } from "../shell/store_context.js";

import type { ViewerElementPick } from "./host_bridge_element_pick.js";
import { activateViewerPick } from "./host_bridge_pick.js";
import type { ViewerPickClaim } from "./host_bridge_pick_claim.js";
import { usePickDelivery, viewerPickFrames } from "./host_bridge_pick_wait.js";
import type { ViewerInspectionGeometryOwnership } from "./inspection_geometry_ownership.js";
import type { ViewerInspectionPresentation } from "./inspection_layer.js";
import type { Picking } from "./picking.js";

interface HostHandleInput {
  cancellation: MutableRefObject<AbortController | undefined>;
  clearInspection(reason?: PickEnd): void;
  elementPick: ViewerElementPick;
  geometry: ViewerInspectionGeometryOwnership;
  handleRef: MoklyViewerProps["ref"];
  highlightElements: MoklyViewerHandle["highlightElements"];
  highlightInstances: MoklyViewerHandle["highlightInstances"];
  latestStore: MutableRefObject<ReturnType<typeof useShellStore>>;
  operation: MutableRefObject<number>;
  pendingSessions: MutableRefObject<ReadonlySet<ShellFrameSession> | undefined>;
  pickClaim: ViewerPickClaim;
  picking: Picking;
  pickSessions: MutableRefObject<ReadonlySet<ShellFrameSession> | undefined>;
  presentation: MutableRefObject<ViewerInspectionPresentation | undefined>;
  publish(presentation: ViewerInspectionPresentation | undefined): void;
  registry: ShellFrameRegistry | undefined;
  report: ReturnType<typeof viewerFailures>;
  reportElement(error: unknown): Error;
  root: RefObject<HTMLElement | null>;
  visibleCurrentSessions(): readonly ShellFrameSession[];
}

export function useViewerHostHandle({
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
  presentation,
  publish,
  registry,
  report,
  reportElement,
  root,
  visibleCurrentSessions,
}: HostHandleInput): void {
  const hostedRef = useContext(HostHandleRef);
  const presence = useContext(StagePresenceContext);
  const frames = useContext(FrameChooserContext);
  const delivery = usePickDelivery();
  const hostThrew = useContext(HostThrew);
  const inspection = registry?.inspection;
  useImperativeHandle(
    handleRef ?? hostedRef,
    (): MoklyViewerHandle => ({
      select(selection) {
        try {
          flushSync(() => latestStore.current.select(selection));
        } catch (error) {
          throw hostThrew?.(error) ? error : report(error, "selection");
        }
      },
      highlightInstance: (instance) =>
        highlightInstances(instance ? [instance] : []),
      highlightInstances,
      highlightElements,
      async scrollToInstance(instance) {
        if (!registry) throw new Error("The viewer is not ready.");
        try {
          await scrollToInstanceForHost(registry, instance);
        } catch (error) {
          if (registry?.elements.reportedPickError(error))
            throw reportElement(error);
          throw report(error, "frame");
        }
      },
      async scrollToElement(element) {
        if (!registry) throw new FrameError("missing-instance");
        try {
          await scrollToFrameElement(
            registry,
            visibleCurrentSessions(),
            element,
          );
        } catch (error) {
          throw reportElement(error);
        }
      },
      startPick: (target = "instance") =>
        picking.start(async (current) => {
          // A new pick supersedes the pending public operations, as its
          // claim replaces theirs, so their late failures leave it alone.
          cancellation.current?.abort();
          operation.current += 1;
          // Both targets share one claim rule: another owner's claim ends
          // the pick once with cancelled, at that owner's call.
          const watchClaim = (
            controller: ShellInspectionController,
            claim: ShellInspectionClaim,
          ) =>
            pickClaim.watch(controller, claim, () => {
              if (current()) picking.end({ reason: "cancelled" });
            });
          // The pick waits under its claim, so each end rule of a pick also
          // ends the wait.
          const wait = (signal: AbortSignal) =>
            viewerPickFrames({
              current,
              delivery,
              registry,
              sessions: visibleCurrentSessions,
              signal,
            });
          if (target === "instance") {
            return activateViewerPick({
              current,
              geometry,
              inspection,
              pendingSessions,
              pickSessions,
              presentation,
              publish,
              registry,
              root,
              wait,
              watchClaim,
            });
          }
          if (!registry) throw new FrameError("unavailable");
          return elementPick.activate({
            current,
            end: (reason, error) => {
              const wasActive = picking.active;
              picking.end(reason, error);
              if (wasActive && reason.reason === "error") reportElement(error);
            },
            clear: () => {
              geometry.clear();
              flushSync(() => publish(undefined));
            },
            focus: () => root.current?.focus({ preventScroll: true }),
            registry,
            scope() {
              const scope = visibleCurrentSessions();
              pickSessions.current = new Set(scope);
              return scope;
            },
            setSessions(sessions) {
              pickSessions.current = sessions;
            },
            wait,
            watchClaim,
          });
        }, target),
      cancelPick: () => {
        const { active } = picking;
        if (!active && !picking.activating) return;
        clearInspection({ reason: "cancelled" });
        if (active) picking.ends.deliverToCaller();
      },
      setStageView: (view, options) => presence?.setView(view, options),
      showPanel() {
        // The right panel and the dock's control for it show for an entry.
        const current = latestStore.current;
        if (inCompactLayout() && current.state.route.view.kind === "target")
          current.setSheet("panel");
      },
      hidePanel() {
        const current = latestStore.current;
        if (current.state.sheet === "panel") current.setSheet(undefined);
      },
      showFrame: (frame) => frames?.show(frame),
      showMarker: (id) => presence?.showMarker(id),
    }),
    [
      cancellation,
      clearInspection,
      delivery,
      elementPick,
      frames,
      geometry,
      highlightElements,
      highlightInstances,
      hostThrew,
      inspection,
      latestStore,
      operation,
      pendingSessions,
      pickClaim,
      picking,
      pickSessions,
      presence,
      presentation,
      publish,
      registry,
      report,
      reportElement,
      root,
      visibleCurrentSessions,
    ],
  );
}
