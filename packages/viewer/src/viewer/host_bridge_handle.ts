import {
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
import { scrollToFrameElement } from "../shell/frame_element_inspection.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "../shell/frame_registry.js";
import { scrollToInstanceForHost } from "../shell/host_instance_scrolls.js";
import type { useShellStore } from "../shell/store_context.js";

import type { ViewerElementPick } from "./host_bridge_element_pick.js";
import { activateViewerPick } from "./host_bridge_pick.js";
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
  pendingSessions: MutableRefObject<ReadonlySet<ShellFrameSession> | undefined>;
  picking: Picking;
  pickSessions: MutableRefObject<ReadonlySet<ShellFrameSession> | undefined>;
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
  pendingSessions,
  picking,
  pickSessions,
  publish,
  registry,
  report,
  reportElement,
  root,
  visibleCurrentSessions,
}: HostHandleInput): void {
  const inspection = registry?.inspection;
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
          cancellation.current?.abort();
          if (target === "instance") {
            return activateViewerPick({
              current,
              geometry,
              inspection,
              pendingSessions,
              pickSessions,
              publish,
              registry,
              root,
            });
          }
          if (!registry) throw new FrameError("unavailable");
          const scope = visibleCurrentSessions();
          pickSessions.current = new Set(scope);
          return elementPick.activate({
            current,
            end: (reason, error) => {
              const wasActive = picking.active;
              picking.end(reason, error);
              if (wasActive && reason.reason === "error") reportElement(error);
            },
            focus: () => {
              geometry.clear();
              flushSync(() => publish(undefined));
              root.current?.focus({ preventScroll: true });
            },
            registry,
            scope,
            setSessions(sessions) {
              pickSessions.current = sessions;
            },
          });
        }, target),
      cancelPick: () => {
        if (picking.active || picking.activating)
          clearInspection({ reason: "cancelled" });
      },
    }),
    [
      cancellation,
      clearInspection,
      elementPick,
      geometry,
      highlightElements,
      highlightInstances,
      inspection,
      latestStore,
      pendingSessions,
      picking,
      pickSessions,
      publish,
      registry,
      report,
      reportElement,
      root,
      visibleCurrentSessions,
    ],
  );
}
