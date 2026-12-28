/** Authenticated frame events routed through current public inspection ownership. */

import { useCallback } from "react";
import type { MutableRefObject, RefObject } from "react";

import type { Box, FrameEvent } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import type {
  ElementRef,
  InstanceRef,
  PickEnd,
  PickTarget,
  ViewerEvents,
} from "../host/types.js";
import { describeFrameElement } from "../shell/frame_element_descriptions.js";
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
import type { Picking, PickSelection } from "./picking.js";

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
  report(error: unknown, code: "frame", target?: PickTarget): Error;
  /** The kind of target that the shown inspection names. */
  shownTarget(): PickTarget;
  selectedEntryPath: string | null;
}

/** What a click selects for a pick of `target`, if it hit one. */
function pickSelection(
  target: PickTarget | undefined,
  instance: InstanceRef | null,
  element: ElementRef | null,
): PickSelection | undefined {
  if (target === "element" && element) return { reason: "selected", element };
  if (target === "instance" && instance)
    return { reason: "selected", instance };
  return undefined;
}

/**
 * Route events owned by the current public inspection generation. Describe
 * an element from the current layers and call the host in the same event.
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
  shownTarget,
  selectedEntryPath,
}: HostBridgeEventInput) {
  /** End the inspection, and name what the frame shows: its pick, if any. */
  const fail = useCallback(
    (session: ShellFrameSession, code: FrameError["code"]) => {
      const picks = pickSessions.current?.has(session);
      const target = (picks && picking.target) || shownTarget();
      clearInspection({ reason: "error" });
      report(new FrameError(code), "frame", target);
    },
    [clearInspection, picking, pickSessions, report, shownTarget],
  );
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
      if (key !== null && !frameHasInstance(session, key))
        return fail(session, "missing-instance");
      const instance =
        key === null ? null : (frameInstanceRef(session, key) ?? null);
      if (key !== null && !instance) return fail(session, "missing-instance");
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
      if (
        !active.current ||
        session.controller.signal.aborted ||
        !registry.values().includes(session)
      )
        return;
      const detail = { instance, element, boxes, frame };
      if (type === "hover") {
        callbacks.current.onInstanceHover?.(detail);
        return;
      }
      // The first click that hits the pick's target keeps its selection while
      // the host handles it, also against a click that the host causes in its
      // listener.
      const reservation = picks
        ? picking.reserveSelection(pickSelection(target, instance, element))
        : undefined;
      try {
        if (instance) callbacks.current.onInstanceClick?.(detail);
      } finally {
        reservation?.release();
      }
      // The click listener can end or replace the pick.
      if (!reservation || !picking.active || owned !== pickSessions.current)
        return;
      clearInspection(reservation.selection);
      picking.ends.deliver();
    },
    [
      active,
      callbacks,
      clearInspection,
      elementPick,
      fail,
      picking,
      pickSessions,
      registry,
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
        return fail(session, event.code);
      }
      if (event.type === "pick-end") {
        if (!ownedPick) return;
        clearInspection({ reason: "escape" });
        picking.ends.deliver();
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
      fail,
      geometry,
      inspection,
      picking,
      pickSessions,
      receiveInstance,
    ],
  );

  return { receive, receiveInstance };
}
