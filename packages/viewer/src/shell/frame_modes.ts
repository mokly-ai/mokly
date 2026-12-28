/**
 * The one owner of the instance mode and of the element pick stop of each
 * mounted frame. Every `highlight` request and every `pickElements(false)` of
 * the shell and of the host bridge goes through it, so an operation knows
 * which frames can still answer in an earlier mode, and waits only for those
 * and for its own.
 */

import type { MountedFrame } from "@mokly/frame";

import type { ElementMountedFrame } from "./frame_element_session.js";
import {
  attempt,
  during,
  hold,
  isDisposed,
  shown,
} from "./frame_mode_waits.js";
import type { ShellFrameSession } from "./frame_registry.js";
import { ObsoleteInspection } from "./inspection_work.js";

/** An instance mode of a frame, and the keys that it names. */
export interface FrameMode {
  keys: readonly string[];
  mode: "off" | "highlight" | "pick";
}

const OFF: FrameMode = { keys: [], mode: "off" };

/** What the owner knows of one mount. */
interface FrameModeRecord {
  readonly mounted: MountedFrame;
  /** The number of the newest mode request. */
  request: number;
  /** The mode of the newest request, and the usage revision that it met. */
  sent: FrameMode;
  revision: number;
  /** Whether the frame took the mode of the newest request. */
  applied: boolean;
  /** Whether the frame can still report in a mode other than `off`. */
  held: boolean;
  /** Whether the operation that gave the held mode did not commit it yet. */
  uncommitted: boolean;
  /** Whether the operation of the held mode ended. */
  ended: boolean;
  /** The element pick stops that the frame has not answered yet. */
  stopping: Promise<void> | undefined;
}

/** One change of the frame modes for an inspection operation. */
export interface FrameModeChange {
  /**
   * The frames that the operation names, with the mode that each takes. It
   * is read for the clears and again for the new modes, because the shown
   * tab can change between them.
   */
  modes(): ReadonlyMap<ShellFrameSession, FrameMode>;
  /** Throws when the operation or one of its frames is obsolete. */
  check(): void;
  /** Runs before the first frame takes its new mode. */
  onCleared?(): void;
  /**
   * Hears a named frame without an earlier mode that rejects its clear. The
   * operation goes on without the frame. Else the rejection fails it.
   */
  onRejected?(session: ShellFrameSession, error: unknown): void;
  /** Ends the wait for the clear of a named frame without an earlier mode. */
  left?(session: ShellFrameSession): Promise<void> | undefined;
  /**
   * Give an earlier presentation back: a frame that still has its mode gets
   * no request. A frame that keeps a mode of the failed operation fails it.
   */
  restores?: boolean;
}

/** The applied frame modes and the element pick stops of one shell root. */
export class FrameModes {
  private readonly records = new WeakMap<ShellFrameSession, FrameModeRecord>();

  constructor(private readonly sessions: () => readonly ShellFrameSession[]) {}

  /** Request a mode of one mount. The answer rejects as the frame does. */
  send(
    session: ShellFrameSession,
    mounted: MountedFrame,
    mode: FrameMode,
  ): Promise<void> {
    const record = this.record(session, mounted);
    const request = ++record.request;
    record.sent = mode;
    record.revision = session.usageRevision;
    record.applied = false;
    if (mode.mode !== "off") {
      record.held = true;
      record.uncommitted = true;
      record.ended = false;
    }
    const settled = (applied: boolean, left: boolean) => {
      if (request !== record.request) return;
      record.applied = applied;
      if (left) record.held = false;
    };
    return attempt(() => mounted.highlight(mode.keys, mode.mode)).then(
      () => settled(true, mode.mode === "off"),
      (error: unknown) => {
        // A frame that refuses a highlight takes mode `off`. A frame that
        // refuses a clear keeps its mode, unless its mount ended.
        settled(false, mode.mode !== "off" || isDisposed(error));
        throw error;
      },
    );
  }

  /** Keep the modes of an operation that succeeded. */
  commit(): void {
    for (const record of this.present()) record.uncommitted = false;
  }

  /** End the modes of an operation that failed or gave way before it showed. */
  abandon(): void {
    for (const record of this.present())
      if (record.uncommitted) {
        record.uncommitted = false;
        record.ended = true;
      }
  }

  /**
   * Clear every frame that no operation names, and give the named frames
   * their modes after that. The change waits for the named frames, and for
   * each other frame whose earlier mode or element pick it replaces, so no
   * two modes work beside each other. Every other mounted frame gets its
   * clear too, and nothing waits for it or hears its failure. A frame can
   * run host code in its request, so each request checks the operation first.
   */
  async change(change: FrameModeChange): Promise<void> {
    const { check, left, onCleared, onRejected, restores = false } = change;
    check();
    const first = change.modes();
    const waits: Promise<unknown>[] = [];
    for (const session of this.sessions()) {
      const named = first.get(session);
      const stop = this.stopping(session);
      if (stop && (named || shown(session))) hold(waits, during(session, stop));
      const { mounted } = session;
      if (named && named.mode !== "off" && !this.conflicts(session, named))
        continue;
      if (!mounted) continue;
      if (restores && this.has(session, OFF)) continue;
      check();
      const replaced = this.replaces(session);
      const cleared = this.send(session, mounted, OFF);
      const settled = cleared.catch((error: unknown) => {
        if (!replaced && (!named || restores)) return;
        if (!named && isDisposed(error)) return;
        if (replaced || !onRejected) throw error;
        onRejected(session, error);
      });
      if (replaced) hold(waits, during(session, settled));
      else if (named) {
        const leaves = left?.(session);
        const wait = during(session, settled);
        hold(waits, leaves ? Promise.race([wait, leaves]) : wait);
      }
    }
    if (waits.length) await Promise.all(waits);
    check();
    onCleared?.();
    const given: Promise<unknown>[] = [];
    for (const [session, mode] of change.modes()) {
      if (mode.mode === "off" && first.get(session)?.mode === "off") continue;
      if (restores && this.has(session, mode)) continue;
      const { mounted } = session;
      if (!mounted) throw new ObsoleteInspection();
      check();
      hold(given, during(session, this.send(session, mounted, mode)));
    }
    if (given.length) await Promise.all(given);
    check();
  }

  /** Clear every mounted frame at the end of an operation. */
  async clear(): Promise<void> {
    await Promise.allSettled(
      this.sessions().map((session) => {
        if (!session.mounted) return undefined;
        const cleared = this.send(session, session.mounted, OFF);
        this.record(session, session.mounted).ended = true;
        return cleared;
      }),
    );
  }

  /** Stop the element pick of one frame, after its earlier stops. */
  stopPick(session: ShellFrameSession, mounted: ElementMountedFrame): void {
    const record = this.record(session, mounted);
    // A stop that the frame rejects still counts: an adapter can stop the
    // pick and then reject.
    const pending = Promise.allSettled([
      record.stopping,
      attempt(() => mounted.pickElements(false)),
    ]).then(() => undefined);
    record.stopping = pending;
    void pending.then(() => {
      if (record.stopping === pending) record.stopping = undefined;
    });
  }

  /**
   * Wait until these frames, or else the ones that the reader sees, answered
   * their element pick stops, if any runs.
   */
  picksStopped(
    sessions: readonly ShellFrameSession[] = this.sessions().filter(shown),
  ): Promise<unknown> | undefined {
    const stops = sessions.flatMap((session) => {
      const stop = this.stopping(session);
      return stop ? [during(session, stop)] : [];
    });
    return stops.length ? Promise.all(stops) : undefined;
  }

  private record(
    session: ShellFrameSession,
    mounted: MountedFrame,
  ): FrameModeRecord {
    const known = this.records.get(session);
    if (known?.mounted === mounted) return known;
    const record: FrameModeRecord = {
      mounted,
      request: 0,
      sent: OFF,
      revision: session.usageRevision,
      applied: false,
      held: false,
      uncommitted: false,
      ended: false,
      stopping: undefined,
    };
    this.records.set(session, record);
    return record;
  }

  /** The records of the present mounts of these sessions. */
  private present(sessions = this.sessions()): readonly FrameModeRecord[] {
    return sessions.flatMap((session) => {
      const record = this.records.get(session);
      return record && record.mounted === session.mounted ? [record] : [];
    });
  }

  private stopping(session: ShellFrameSession): Promise<void> | undefined {
    return this.present([session])[0]?.stopping;
  }

  /**
   * Whether an operation that clears this frame replaces an earlier mode of
   * it: a mode of the operation before, or a mode of an ended operation in a
   * frame that the reader still sees.
   */
  private replaces(session: ShellFrameSession): boolean {
    const [record] = this.present([session]);
    return Boolean(record?.held && (!record.ended || shown(session)));
  }

  /** Whether the frame can still answer in another mode than `mode`. */
  private conflicts(session: ShellFrameSession, { mode }: FrameMode): boolean {
    const [record] = this.present([session]);
    return Boolean(
      record?.held && record.sent.mode !== "off" && record.sent.mode !== mode,
    );
  }

  /** Whether the frame surely has this mode, for its present usage. */
  private has(session: ShellFrameSession, mode: FrameMode): boolean {
    const [record] = this.present([session]);
    if (mode.mode === "off") return !record?.held;
    return (
      record !== undefined &&
      record.held &&
      record.applied &&
      record.revision === session.usageRevision &&
      record.sent.mode === mode.mode &&
      record.sent.keys.length === mode.keys.length &&
      record.sent.keys.every((key, index) => key === mode.keys[index])
    );
  }
}
