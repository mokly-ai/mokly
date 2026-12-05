import type { MountedFrame } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import type { PickEnd } from "../host/types.js";
import type { ElementMountedFrame } from "../shell/frame_element_session.js";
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

interface ElementPickInput {
  current(): boolean;
  end(reason: PickEnd, error?: unknown): void;
  focus(): void;
  registry: ShellFrameRegistry;
  scope: readonly ShellFrameSession[];
  setSessions(sessions: ReadonlySet<ShellFrameSession>): void;
}

/** Own the frame requests and the runtime-check listener for one element pick. */
export class ViewerElementPick {
  private release: (() => void) | undefined;

  stop(): boolean {
    const release = this.release;
    this.release = undefined;
    release?.();
    return Boolean(release);
  }

  async activate({
    current,
    end,
    focus,
    registry,
    scope,
    setSessions,
  }: ElementPickInput) {
    if (!scope.length) throw new FrameError("unavailable");
    const inspection = registry.inspection;
    const captures = scope.map(captureFrame);
    const enabled = new Map<ShellFrameSession, ElementMountedFrame>();
    const claim = inspection.claim("pick");
    const valid = () => current() && inspection.current(claim);
    let unwatch: (() => void) | undefined;
    const unsubscribe = inspection.subscribe(() => {
      if (current() && !inspection.current(claim)) end({ reason: "cancelled" });
    });
    const unsubscribeRegistry = registry.subscribe(() => {
      const mounted = new Set(registry.values());
      if (scope.every((session) => mounted.has(session))) return;
      queueMicrotask(() => {
        if (valid()) end({ reason: "navigation" });
      });
    });
    this.release = () => {
      unwatch?.();
      unsubscribe();
      unsubscribeRegistry();
      registry.elements.stopPickFrames(enabled.values());
      inspection.release(claim);
    };

    await inspection.run(claim, async () => {
      await registry.elements.waitForPickStop();
      if (!valid()) throw new ObsoleteInspection();
      const states = await Promise.all(
        scope.map((frame) => registry.elements.preparePick(frame)),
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
          state?.kind === "ready" &&
          session.elementMapIdentity?.kind === "document" &&
          validFrameUsage(session)
        )
          eligible.set(session, state.mounted);
      }
      if (!eligible.size)
        throw new FrameError(
          states.some(
            (state) => state.kind === "unavailable" && state.reason === "check",
          )
            ? "invalid-boundary"
            : "unavailable",
        );
      await turnOffFrameHighlights(registry, eligible);
      if (!valid()) throw new ObsoleteInspection();
      setSessions(new Set(eligible.keys()));
      await Promise.all(
        [...eligible].map(async ([session, mounted]) => {
          enabled.set(session, mounted);
          await mounted.pickElements(true);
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
