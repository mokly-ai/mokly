/**
 * The screen that waits, under the
 * [standby contract](../../../../docs/protocol/mokly-shell-standby.md). One
 * owner in each shell holds at most one screen whose page each frame with a
 * match loads behind its live page. The owner decides the start of that
 * screen, its replacement, each load again, and each end. The frames read it
 * and keep their own elements and mounts.
 */

import type { ShellRoute } from "./routes.js";

/** The screen that waits, as the frames read it. */
export interface StandbyScreen {
  /**
   * Names one standby. An intent on another screen, or an intent after an
   * end, gives a new one.
   */
  readonly id: number;
  /** Advances each time the standby loads again for another `detailId`. */
  readonly load: number;
  readonly entryPath: string;
  /** The fragment of the link, which the next page opens at. */
  readonly fragment: string | undefined;
  /** The viewport and the scheme that the link names, if it names them. */
  readonly viewport?: ShellRoute["viewport"];
  readonly colorScheme?: ShellRoute["colorScheme"];
  /** The `detailId` of the screen's family when the standby loaded. */
  readonly detailId: string | undefined;
  /** The deployment of the index at the intent. */
  readonly deploymentId: string | undefined;
  /** The frame registry of the shell at the intent. */
  readonly registry: object | undefined;
}

/** The screen that an intent names, with its family's `detailId`. */
export interface StandbyRequest {
  entryPath: string;
  fragment?: string | undefined;
  viewport?: ShellRoute["viewport"];
  colorScheme?: ShellRoute["colorScheme"];
  detailId: string | undefined;
  deploymentId: string | undefined;
}

/** What a revision of the index says of the screen that waits. */
export interface StandbyRevision {
  deploymentId: string | undefined;
  /**
   * The family of a current screen: its `detailId`, or `undefined` when the
   * index holds no current screen at the path.
   */
  family(entryPath: string): { detailId: string | undefined } | undefined;
}

/** The timers of the owner, which a test can replace. */
export interface StandbyClock {
  clear(handle: unknown): void;
  set(run: () => void, delay: number): unknown;
}

/** How long a standby waits for a click on its link. */
export const STANDBY_LIFETIME_MS = 30_000;

const windowClock: StandbyClock = {
  clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  set: (run, delay) => setTimeout(run, delay),
};

/** The one screen that waits in a shell. */
export class StandbyOwner {
  #screen: StandbyScreen | undefined;
  #ids = 0;
  #timer: unknown;
  #shown: string | undefined;
  #frames: string | undefined;
  #deployment: { id: string | undefined } | undefined;
  #registry: object | undefined;
  readonly #listeners = new Set<() => void>();

  constructor(private readonly clock: StandbyClock = windowClock) {}

  /** The screen that waits, the same object until it changes. */
  readonly snapshot = (): StandbyScreen | undefined => this.#screen;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  /**
   * Hear an intent on the link of a screen. The shown screen starts nothing.
   * The screen that waits keeps its standby and waits 30 seconds again.
   * Another screen replaces it.
   */
  intend(request: StandbyRequest): void {
    if (request.entryPath === this.#shown) return;
    const held = this.#screen;
    if (
      held?.entryPath !== request.entryPath ||
      held.fragment !== request.fragment ||
      held.viewport !== request.viewport ||
      held.colorScheme !== request.colorScheme
    )
      this.#publish({
        id: (this.#ids += 1),
        load: 0,
        entryPath: request.entryPath,
        fragment: request.fragment,
        ...(request.viewport ? { viewport: request.viewport } : {}),
        ...(request.colorScheme ? { colorScheme: request.colorScheme } : {}),
        detailId: request.detailId,
        deploymentId: request.deploymentId,
        registry: this.#registry,
      });
    this.clock.clear(this.#timer);
    const id = this.#screen?.id;
    this.#timer = this.clock.set(() => this.end(id), STANDBY_LIFETIME_MS);
  }

  /**
   * Hear the entry that the shell shows. A move to another entry ends the
   * standby: the frames of the screen that waits took its pages at the
   * switch, and any other move does not open it.
   */
  show(entryPath: string | undefined): void {
    if (entryPath === this.#shown) return;
    this.#shown = entryPath;
    this.end();
  }

  /**
   * Hear the frame registry of the shell. Another registry ends the
   * standby, because its pages belong to the registry of the intent.
   */
  bind(registry: object | undefined): void {
    if (registry === this.#registry) return;
    this.#registry = registry;
    this.end();
  }

  /**
   * Hear which frames the canvas shows, as one key. A change of the shown
   * schemes or viewports, or of the frame that the compact layout picks,
   * ends the standby.
   */
  frames(key: string): void {
    if (key === this.#frames) return;
    const first = this.#frames === undefined;
    this.#frames = key;
    if (!first) this.end();
  }

  /**
   * Hear a revision of the index. Another deployment, or a revision without
   * the screen, ends the standby. Another `detailId` of the screen's family
   * loads it again, and its 30 seconds go on.
   */
  revise(revision: StandbyRevision): void {
    const deployment = this.#deployment;
    this.#deployment = { id: revision.deploymentId };
    const held = this.#screen;
    if (!held) return;
    if (deployment && deployment.id !== revision.deploymentId) {
      this.end();
      return;
    }
    const family = revision.family(held.entryPath);
    if (!family) this.end();
    else if (family.detailId !== held.detailId)
      this.#publish({
        ...held,
        load: held.load + 1,
        detailId: family.detailId,
      });
  }

  /** End the standby, or only the standby `id` when it is given. */
  end(id?: number): void {
    if (!this.#screen || (id !== undefined && this.#screen.id !== id)) return;
    this.clock.clear(this.#timer);
    this.#timer = undefined;
    this.#publish(undefined);
  }

  #publish(screen: StandbyScreen | undefined): void {
    this.#screen = screen;
    for (const listener of [...this.#listeners]) listener();
  }
}
