import type { MountedFrame } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import type { PickEnd } from "../host/types.js";
import type { ElementMountedFrame } from "../shell/frame_element_session.js";
import type { ShellInspectionController } from "../shell/frame_inspection_controller.js";
import type { ShellInspectionClaim } from "../shell/frame_inspection_types.js";
import {
  captureFrame,
  currentFrameCapture,
  validFrameUsage,
} from "../shell/frame_instances.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "../shell/frame_registry.js";
import { ObsoleteInspection } from "../shell/inspection_work.js";

import { restartFramePick } from "./host_bridge_element_restart.js";

interface ElementPickInput {
  current(): boolean;
  end(reason: PickEnd, error?: unknown): void;
  focus(): void;
  registry: ShellFrameRegistry;
  /** The frames of the pick, which the pick reads after its wait. */
  scope(): readonly ShellFrameSession[];
  setSessions(sessions: ReadonlySet<ShellFrameSession>): void;
  /** Wait, under the pick's claim, until the shown frames can take the pick. */
  wait(signal: AbortSignal): Promise<void>;
  /** Watch the pick's claim from the call that takes it. */
  watchClaim(
    inspection: ShellInspectionController,
    claim: ShellInspectionClaim,
  ): void;
}

interface ActiveElementPick {
  /** The frames whose clicks pick nothing until their pick starts again. */
  readonly held: ReadonlySet<ShellFrameSession>;
  owns(session: ShellFrameSession): boolean;
  release(): void;
  restart(sessions: readonly ShellFrameSession[]): void;
}

/**
 * Own the frame requests, the failed-list listener, and the restarts after
 * usage updates for one element pick.
 */
export class ViewerElementPick {
  private active: ActiveElementPick | undefined;

  stop(): boolean {
    const active = this.active;
    this.active = undefined;
    active?.release();
    return Boolean(active);
  }

  /** Whether a click in this frame picks nothing while its pick restarts. */
  holds(session: ShellFrameSession): boolean {
    return this.active?.held.has(session) ?? false;
  }

  /**
   * Whether the pick ends when this frame leaves: each frame that showed at
   * its start, also one that offers no element.
   */
  owns(session: ShellFrameSession): boolean {
    return this.active?.owns(session) ?? false;
  }

  /** Start the element pick of these frames again after their usage update. */
  restart(sessions: readonly ShellFrameSession[]): void {
    this.active?.restart(sessions);
  }

  async activate({
    current,
    end,
    focus,
    registry,
    scope: readScope,
    setSessions,
    wait,
    watchClaim,
  }: ElementPickInput) {
    const inspection = registry.inspection;
    const enabled = new Map<ShellFrameSession, ElementMountedFrame>();
    const held = new Set<ShellFrameSession>();
    // The claim holds from the call on, also through the wait.
    const claim = inspection.claim("pick");
    watchClaim(inspection, claim);
    const valid = () => current() && inspection.current(claim);
    let scope: readonly ShellFrameSession[] = [];
    /** The frames of the scope that the pick did not leave out. */
    let frames = new Set<ShellFrameSession>();
    /** Ends the wait for the start of a frame that leaves the pick. */
    const leaving = new Map<ShellFrameSession, () => void>();
    let failure: { error: unknown } | undefined;
    // Until `onPickStart`, a frame that fails leaves only itself out, and
    // the call rejects when no frame is left.
    const leaveOut = (session: ShellFrameSession) => {
      if (!valid() || !frames.delete(session)) return;
      setSessions(new Set(frames));
      if (!frames.size)
        return end(
          { reason: "evidence" },
          failure ? failure.error : new FrameError("unavailable"),
        );
      const mounted = enabled.get(session);
      enabled.delete(session);
      if (mounted) registry.elements.stopPickFrames([mounted]);
      leaving.get(session)?.();
    };
    let unwatch: (() => void) | undefined;
    let unsubscribeRegistry = () => {};
    this.active = {
      held,
      owns: (session) => scope.includes(session),
      release() {
        unwatch?.();
        unsubscribeRegistry();
        registry.elements.stopPickFrames(enabled.values());
        inspection.release(claim);
      },
      restart(sessions) {
        for (const session of sessions)
          void restartFramePick({
            enabled,
            end,
            held,
            registry,
            session,
            valid,
          });
      },
    };

    await inspection.run(claim, async (_current, signal) => {
      await wait(signal);
      if (!valid()) throw new ObsoleteInspection();
      scope = readScope();
      if (!scope.length) throw new FrameError("unavailable");
      const captures = scope.map(captureFrame);
      unsubscribeRegistry = registry.subscribe(() => {
        const mounted = new Set(registry.values());
        if (scope.every((session) => mounted.has(session))) return;
        queueMicrotask(() => {
          if (valid()) end({ reason: "navigation" });
        });
      });
      await registry.elements.waitForPickStop();
      if (!valid()) throw new ObsoleteInspection();
      frames = new Set(scope);
      unwatch = registry.elements.watchPickStart(scope, leaveOut);
      const states = await Promise.all(
        scope.map((frame) => registry.elements.prepare(frame)),
      );
      if (
        !valid() ||
        captures.some((capture) => !currentFrameCapture(registry, capture))
      )
        throw new ObsoleteInspection();
      const eligible = new Map<ShellFrameSession, ElementMountedFrame>();
      for (const [index, session] of scope.entries()) {
        const state = states[index];
        if (
          frames.has(session) &&
          state?.kind === "ready" &&
          validFrameUsage(session)
        )
          eligible.set(session, state.mounted);
      }
      if (!eligible.size) throw new FrameError("unavailable");
      frames = new Set(eligible.keys());
      await turnOffFrameHighlights(registry, eligible);
      if (!valid()) throw new ObsoleteInspection();
      setSessions(new Set(frames));
      await Promise.all(
        [...eligible].map(async ([session, mounted]) => {
          if (!frames.has(session)) return;
          enabled.set(session, mounted);
          const left = new Promise<void>((resolve) =>
            leaving.set(session, resolve),
          );
          const start = async () => {
            try {
              await mounted.pickElements(true);
            } catch (error) {
              failure ??= { error };
              leaveOut(session);
            }
          };
          await Promise.race([start(), left]);
        }),
      );
      if (valid()) focus();
    });

    return () => {
      unwatch = registry.elements.watchPick(
        enabled.keys(),
        () => {
          if (valid()) end({ reason: "evidence" });
        },
        (error) => {
          if (valid()) end({ reason: "error" }, error);
        },
      );
    };
  }
}

/** Apply mode off before element picking starts or element masks replace a highlight. */
export async function turnOffFrameHighlights(
  registry: ShellFrameRegistry,
  required: ReadonlyMap<ShellFrameSession, MountedFrame> = new Map(),
): Promise<void> {
  await Promise.all(
    registry.values().map(async (session) => {
      const mounted = required.get(session);
      if (mounted) await mounted.highlight([], "off");
      else {
        try {
          await session.mounted?.highlight([], "off");
        } catch {
          // A frame outside the interaction can already be disposed.
        }
      }
    }),
  );
}
