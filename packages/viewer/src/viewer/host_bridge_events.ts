/** Authenticated frame events routed through current public inspection ownership. */

import { useCallback } from "react";
import type { MutableRefObject, RefObject } from "react";

import type { Box, FrameEvent } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import type { PickEnd, ViewerEvents } from "../host/types.js";
import { frameElementRef } from "../shell/frame_element_targets.js";
import type { ShellInspectionController } from "../shell/frame_inspection_controller.js";
import {
  frameHasInstance,
  frameInstanceRef,
  validFrameUsage,
} from "../shell/frame_instances.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "../shell/frame_registry.js";

import type { ViewerElementPick } from "./host_bridge_element_pick.js";
import type { ViewerInspectionGeometryOwnership } from "./inspection_geometry_ownership.js";
import type { Picking } from "./picking.js";

interface HostBridgeEventInput {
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

/** Route only events owned by the current public inspection generation. */
export function useHostBridgeEvents({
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
  const receiveInstance = useCallback(
    (
      session: ShellFrameSession,
      key: string | null,
      boxes: readonly Box[],
      type: "click" | "hover",
      number?: number,
    ) => {
      if (key !== null && !frameHasInstance(session, key)) {
        clearInspection({ reason: "error" });
        report(new FrameError("missing-instance"), "frame");
        return;
      }
      const instance = key === null ? null : frameInstanceRef(session, key);
      if (key !== null && !instance) {
        clearInspection({ reason: "error" });
        report(new FrameError("missing-instance"), "frame");
        return;
      }
      const detail = {
        instance: instance ?? null,
        element: frameElementRef(
          session,
          registry?.elements.getState(session),
          number,
        ),
        boxes,
        frame: {
          entryPath: selectedEntryPath ?? session.identity.entryPath,
          ...(session.identity.stepIndex === undefined
            ? {}
            : { stepIndex: session.identity.stepIndex }),
        },
      };
      if (type === "hover") {
        callbacks.current.onInstanceHover?.(detail);
        return;
      }
      const owned = pickSessions.current;
      const target = picking.target;
      if (instance) callbacks.current.onInstanceClick?.(detail);
      // A frame whose element pick starts again after a usage update picks
      // nothing until that start settles.
      if (
        !picking.active ||
        owned !== pickSessions.current ||
        !owned?.has(session) ||
        elementPick.holds(session)
      )
        return;
      if (target === "element" && detail.element)
        clearInspection({ reason: "selected", element: detail.element });
      if (target === "instance" && instance)
        clearInspection({ reason: "selected", instance });
    },
    [
      callbacks,
      clearInspection,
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
