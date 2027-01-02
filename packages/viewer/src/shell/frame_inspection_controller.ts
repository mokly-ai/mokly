/** One cancellable inspection owner shared by a React shell root. */

import { FrameError } from "@mokly/frame/internal";

import type { InstanceRef } from "../host/types.js";

import { ShellInspectionClaims } from "./frame_inspection_claims.js";
import type {
  ShellClaimOptions,
  ShellHighlightActivation,
  ShellHighlightOptions,
  ShellInspectionClaim,
} from "./frame_inspection_types.js";
import {
  AbsentInstanceError,
  captureFrame,
  currentFrameCapture,
  frameIsShown,
  frameTargetKeys,
  loadedFrame,
  matchFrameInstances,
  validFrameUsage,
} from "./frame_instances.js";
import { activateFramePick, type ShellPickScope } from "./frame_pick.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";
import { ObsoleteInspection, untilObsolete } from "./inspection_work.js";

interface ShellPickOptions extends Pick<ShellClaimOptions, "onTaken"> {
  readonly commits?: boolean;
}

interface PickActivation {
  readonly claim: ShellInspectionClaim;
  readonly promise: Promise<void>;
}

/**
 * Coordinate toolbar and public-handle inspection over the same sessions,
 * under the claims of `ShellInspectionClaims`.
 */
export class ShellInspectionController extends ShellInspectionClaims {
  private pick: PickActivation | undefined;

  subscribeEvents(
    listener: Parameters<ShellFrameRegistry["subscribeEvents"]>[0],
  ): () => void {
    return this.registry.subscribeEvents(listener);
  }

  sessions(): readonly ShellFrameSession[] {
    return this.registry.values();
  }

  visibleSessions(): readonly ShellFrameSession[] {
    return this.registry.values().filter(frameIsShown);
  }

  /**
   * Whether `visibleSessions` holds the session. It reads the layout of that
   * frame alone, so a listener can ask it for each event of a frame.
   */
  isVisible(session: ShellFrameSession): boolean {
    return this.registry.values().includes(session) && frameIsShown(session);
  }

  cancelPick(): void {
    const claim = this.getSnapshot().active;
    if (claim?.kind !== "pick") return;
    if (this.pick?.claim.id === claim.id) this.pick = undefined;
    this.release(claim);
  }

  /** Cancel the pick, or end one that failed before its start. */
  async endPick(failed: boolean): Promise<void> {
    const claim = this.getSnapshot().active;
    if (!failed) this.cancelPick();
    else if (claim?.kind === "pick") await this.fail(claim);
  }

  async highlightInstances(
    instances: readonly InstanceRef[],
    scope: readonly ShellFrameSession[] = this.visibleSessions(),
    { onClaim, restores = false, signal }: ShellHighlightOptions = {},
  ): Promise<ShellHighlightActivation | undefined> {
    if (!instances.length) {
      await this.clearHighlight();
      return;
    }
    const targets = matchFrameInstances(scope, instances);
    const sessions = [...new Set(targets.map(({ session }) => session))];
    const captures = sessions.map(captureFrame);
    const claim = this.claim("highlight", { restores });
    onClaim?.(claim);
    const activate = async (current: () => boolean) => {
      const check = () => {
        if (signal?.aborted) throw new ObsoleteInspection();
        if (
          !current() ||
          captures.some(
            (capture) => !currentFrameCapture(this.registry, capture),
          )
        )
          throw new FrameError("missing-instance");
        if (
          sessions.some(
            (session) =>
              session.status !== "ready" || !validFrameUsage(session),
          )
        )
          throw new AbsentInstanceError();
      };
      await Promise.all(
        captures.map((capture) => loadedFrame(this.registry, capture)),
      );
      const keys = [...frameTargetKeys(targets)].map(
        ([session, sessionKeys]) => [session, [...sessionKeys]] as const,
      );
      await this.highlightModes.present(
        claim,
        new Map(keys),
        "highlight",
        check,
      );
      if (!onClaim) this.settle(claim);
    };
    try {
      await untilObsolete(signal ? [signal] : [], () =>
        this.run(claim, activate),
      );
    } catch (error) {
      await this.fail(claim);
      throw error;
    }
    return { claim, sessions };
  }

  async highlightInstance(
    instance: InstanceRef | null,
    scope: readonly ShellFrameSession[] = this.visibleSessions(),
  ): Promise<void> {
    await this.highlightInstances(instance ? [instance] : [], scope);
  }

  async scrollToInstance(
    instance: InstanceRef,
    scope: readonly ShellFrameSession[] = this.visibleSessions(),
  ): Promise<void> {
    const target = matchFrameInstances(scope, [instance])[0]!;
    const capture = captureFrame(target.session);
    await this.registry.elements.inspect(target.session, () =>
      this.runCurrent(async (current) => {
        const mounted = await loadedFrame(this.registry, capture);
        if (!current() || !currentFrameCapture(this.registry, capture))
          throw new FrameError("disposed");
        await mounted.scrollTo(target.key);
      }),
    );
  }

  /**
   * Take the pick's claim at once, then activate the pick of `scope`, which
   * a function can give after a wait under the claim. The pick commits once
   * its frames pick, unless the caller, which has more to do, settles it.
   */
  startPick(
    scope: ShellPickScope,
    { commits = true, onTaken }: ShellPickOptions = {},
  ): Promise<void> {
    const active = this.pick;
    if (active && this.current(active.claim)) return active.promise;
    const shown = this.getSnapshot().active;
    if (shown?.kind === "pick" && this.current(shown)) return Promise.resolve();
    const claim = this.claim("pick", { onTaken });
    const activation = this.run(claim, async (current, signal) => {
      await activateFramePick(this.registry, scope, current, signal);
      if (commits) this.settle(claim);
    }).catch(async (error: unknown) => {
      await this.fail(claim);
      throw error;
    });
    const pick = { claim, promise: activation };
    this.pick = pick;
    const settled = () => {
      if (this.pick === pick) this.pick = undefined;
    };
    void activation.then(settled, settled);
    return activation;
  }
}
