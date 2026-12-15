/** Authenticated frame events routed through current public inspection ownership. */

import { useCallback, useState } from "react";
import type { MutableRefObject, RefObject } from "react";

import type { Box, FrameEvent } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import type { ElementRef, PickEnd, ViewerEvents } from "../host/types.js";
import { describeFrameElement } from "../shell/frame_element_descriptions.js";
import type { ShellInspectionController } from "../shell/frame_inspection_controller.js";
import {
  captureFrame,
  currentFrameCapture,
  frameHasInstance,
  frameInstanceRef,
  validFrameUsage,
} from "../shell/frame_instances.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "../shell/frame_registry.js";

import type { ViewerElementPick } from "./host_bridge_element_pick.js";
import { OrderedDelivery } from "./host_event_delivery.js";
import type { ViewerInspectionGeometryOwnership } from "./inspection_geometry_ownership.js";
import type { Picking } from "./picking.js";

interface HostBridgeEventInput {
  active: MutableRefObject<boolean>;
  callbacks: RefObject<ViewerEvents>;
  clearInspection(reason?: PickEnd): void;
  elementPick: ViewerElementPick;
  geometry: ViewerInspectionGeometryOwnership;
  inspection: ShellInspectionController | undefined;
  picking: Picking;
  pickSessions: MutableRefObject<ReadonlySet<ShellFrameSession> | undefined>;
  registry: ShellFrameRegistry | undefined;
  report(error: unknown, code: "frame"): Error;
  selectedEntryPath: string | null;
}

/**
 * Route only events owned by the current public inspection generation. A
 * hover or a click that names an element waits for the element's
 * description, and the events reach the host in the order of their frame
 * events.
 */
export function useHostBridgeEvents({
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
  selectedEntryPath,
}: HostBridgeEventInput) {
  const [delivery] = useState(() => new OrderedDelivery());
  const receiveInstance = useCallback(
    (
      session: ShellFrameSession,
      key: string | null,
      boxes: readonly Box[],
      type: "click" | "hover",
      number?: number,
    ) => {
      // Frame events reach the bridge through the registry.
      if (!registry) return;
      if (key !== null && !frameHasInstance(session, key)) {
        clearInspection({ reason: "error" });
        report(new FrameError("missing-instance"), "frame");
        return;
      }
      const instance =
        key === null ? null : (frameInstanceRef(session, key) ?? null);
      if (key !== null && !instance) {
        clearInspection({ reason: "error" });
        report(new FrameError("missing-instance"), "frame");
        return;
      }
      const frame = {
        entryPath: selectedEntryPath ?? session.identity.entryPath,
        ...(session.identity.stepIndex === undefined
          ? {}
          : { stepIndex: session.identity.stepIndex }),
      };
      // The pick of the click, unless the frame's pick starts again after a
      // usage update, which picks nothing until that start settles.
      const owned = pickSessions.current;
      const picks =
        type === "click" &&
        picking.active &&
        Boolean(owned?.has(session)) &&
        !elementPick.holds(session);
      const target = picking.target;
      const host = callbacks.current;
      // Only a listener and an element pick read the element's description.
      const listens =
        type === "hover"
          ? host.onInstanceHover
          : instance && host.onInstanceClick;
      const named = Boolean(listens) || (picks && target === "element");
      const element = named
        ? describeFrameElement(registry, session, number)
        : null;
      const capture = captureFrame(session);
      const deliver = (described: ElementRef | null) => {
        if (!active.current || !currentFrameCapture(registry, capture)) return;
        const detail = { instance, element: described, boxes, frame };
        if (type === "hover") {
          callbacks.current.onInstanceHover?.(detail);
          return;
        }
        if (instance) callbacks.current.onInstanceClick?.(detail);
        // Another owner, or another pick, can end the pick before the click.
        if (!picks || !picking.active || owned !== pickSessions.current) return;
        if (target === "element" && described)
          clearInspection({ reason: "selected", element: described });
        if (target === "instance" && instance)
          clearInspection({ reason: "selected", instance });
      };
      delivery.run(element, deliver);
    },
    [
      active,
      callbacks,
      clearInspection,
      delivery,
      elementPick,
      picking,
      pickSessions,
      registry,
      report,
      selectedEntryPath,
    ],
  );

  const receive = useCallback(
    (session: ShellFrameSession, event: FrameEvent) => {
      if (event.type === "canvas-pointer") return;
      const current = inspection?.sessions().includes(session) ?? false;
      const visible = inspection?.visibleSessions().includes(session) ?? false;
      const ownedPick = current && Boolean(pickSessions.current?.has(session));
      const ownedPresentation = current && geometry.owns(session);
      if (event.type === "error") {
        if (!ownedPick && !ownedPresentation) return;
        clearInspection({ reason: "error" });
        report(new FrameError(event.code), "frame");
        return;
      }
      if (event.type === "pick-end") {
        if (!ownedPick) return;
        clearInspection({ reason: "escape" });
        return;
      }
      if (!current || !visible || !validFrameUsage(session)) return;
      if (event.type === "hover" || event.type === "click")
        receiveInstance(
          session,
          event.key,
          event.boxes,
          event.type,
          event.element,
        );
    },
    [
      clearInspection,
      geometry,
      inspection,
      picking,
      pickSessions,
      receiveInstance,
      report,
    ],
  );

  return { receive, receiveInstance };
}
