import { FrameError } from "@mokly/frame/internal";

import type { PickEnd } from "../host/types.js";
import type { ElementMountedFrame } from "../shell/frame_element_session.js";
import { lostElements } from "../shell/frame_element_targets.js";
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

const OFF = { keys: [], mode: "off" } as const;

interface ElementPickInput {
  /** Drop the highlight that the pick replaces. */
  clear(): void;
  current(): boolean;
  end(reason: PickEnd, error?: unknown): void;
  focus(): void;
  registry: ShellFrameRegistry;
  /** The frames of the pick, which the pick reads after its wait. */
  scope(): readonly ShellFrameSession[];
  setSessions(sessions: ReadonlySet<ShellFrameSession>): void;
  /** Ends the pick when another owner takes the inspection. */
  taken: (() => void) | undefined;
  /** Wait, under the pick's claim, until the shown frames can take the pick. */
  wait(signal: AbortSignal): Promise<void>;
}

interface ActiveElementPick {
  /** The frames whose clicks pick nothing until their pick starts again. */
  readonly held: ReadonlySet<ShellFrameSession>;
  owns(session: ShellFrameSession): boolean;
  release(failed: boolean): Promise<void>;
  restart(sessions: readonly ShellFrameSession[]): void;
}

/**
 * Own the frame requests, the failed-list listener, and the restarts after
 * usage updates for one element pick.
 */
export class ViewerElementPick {
  private active: ActiveElementPick | undefined;

  /**
   * End the pick. A pick that failed before its start gives the inspection
   * back to the highlight before it, and the result waits for that.
   */
  stop(failed: boolean): Promise<void> | undefined {
    const active = this.active;
    this.active = undefined;
    return active?.release(failed);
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
    clear,
    current,
    end: endPick,
    focus,
    registry,
    scope: readScope,
    setSessions,
    taken,
    wait,
  }: ElementPickInput) {
    const inspection = registry.inspection;
    const enabled = new Map<ShellFrameSession, ElementMountedFrame>();
    const held = new Set<ShellFrameSession>();
    // The claim holds from the call on, also through the wait.
    const claim = inspection.claim("pick", { onTaken: taken });
    const valid = () => current() && inspection.current(claim);
    let scope: readonly ShellFrameSession[] = [];
    /** The frames of the scope that the pick did not leave out. */
    let frames = new Set<ShellFrameSession>();
    /** Ends the wait for the start of a frame that leaves the pick. */
    const leaving = new Map<ShellFrameSession, () => void>();
    const left = new Map<ShellFrameSession, Promise<void>>();
    /** Rejects the start when no frame of the pick is left. */
    let empty: (error: unknown) => void = () => {};
    const emptied = new Promise<never>((_resolve, reject) => {
      empty = reject;
    });
    emptied.catch(() => undefined);
    let failure: { error: unknown } | undefined;
    let started = false;
    /**
     * Whether a frame of the pick ended it. New usage and a newer call end it
     * from outside, also after a frame that left the start lost its elements.
     */
    let lost = false;
    const end: ElementPickInput["end"] = (reason, error) => {
      lost = reason.reason === "evidence";
      endPick(reason, error);
    };
    // Until `onPickStart`, a frame that fails leaves only itself out, and
    // the call rejects when no frame is left.
    const leaveOut = (session: ShellFrameSession) => {
      if (!valid() || !frames.delete(session)) return;
      setSessions(new Set(frames));
      if (!frames.size) {
        const error = failure ? failure.error : new FrameError("unavailable");
        return started ? end({ reason: "evidence" }, error) : empty(error);
      }
      const mounted = enabled.get(session);
      enabled.delete(session);
      if (mounted) inspection.modes.stopPick(session, mounted);
      leaving.get(session)?.();
    };
    let unwatch: (() => void) | undefined;
    let unsubscribeRegistry = () => {};
    this.active = {
      held,
      owns: (session) => scope.includes(session),
      async release(failed) {
        unwatch?.();
        unsubscribeRegistry();
        for (const [session, mounted] of enabled)
          inspection.modes.stopPick(session, mounted);
        const cause = lost ? lostElements(registry, scope) : undefined;
        if (failed) await inspection.fail(claim, cause);
        else inspection.release(claim, cause);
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

    const start = async (_current: () => boolean, signal: AbortSignal) => {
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
      await inspection.modes.picksStopped(scope);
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
      for (const session of eligible.keys())
        left.set(
          session,
          new Promise((resolve) => leaving.set(session, resolve)),
        );
      const reject = (session: ShellFrameSession, error: unknown) => {
        failure ??= { error };
        leaveOut(session);
      };
      await inspection.modes.change({
        modes: () => new Map([...eligible.keys()].map((frame) => [frame, OFF])),
        check() {
          if (!valid()) throw new ObsoleteInspection();
        },
        left: (session) => left.get(session),
        onRejected: reject,
      });
      setSessions(new Set(frames));
      await Promise.all(
        [...eligible].map(async ([session, mounted]) => {
          // A frame can run host code that ends the pick in its own start.
          if (!valid() || !frames.has(session)) return;
          enabled.set(session, mounted);
          const begin = async () => {
            try {
              await mounted.pickElements(true);
            } catch (error) {
              reject(session, error);
            }
          };
          await Promise.race([begin(), left.get(session)]);
        }),
      );
      if (!valid()) return;
      started = true;
      focus();
    };
    await inspection.run(claim, async (running, signal) => {
      try {
        await Promise.race([start(running, signal), emptied]);
      } catch (error) {
        lost = !(error instanceof ObsoleteInspection);
        throw error;
      }
    });

    return () => {
      inspection.settle(claim);
      clear();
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
