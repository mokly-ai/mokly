import type { PickEnd, PickTarget, ViewerEvents } from "../host/types.js";
import { ObsoleteInspection } from "../shell/inspection_work.js";

import { PickEndDelivery } from "./pick_end_delivery.js";

/** The end of a pick that selects a target. */
export type PickSelection = Extract<PickEnd, { reason: "selected" }>;

/** A single cancellable activation shared by all concurrent start requests. */
export class Picking {
  active = false;
  private epoch = 0;
  /** The epoch of the activation whose one selection a click reserved. */
  private reserved: number | undefined;
  private cancellation: AbortController | undefined;
  private pending: Promise<void> | undefined;
  private requested: PickTarget | undefined;
  /** Ends the newest activation when another owner takes the inspection. */
  taken: (() => void) | undefined;
  constructor(
    private events: () => ViewerEvents,
    private available: () => boolean,
    /**
     * Clear what the pick shows. A pick that failed before its start gives
     * the inspection back to the highlight before it.
     */
    private off: (failed: boolean) => void | Promise<void>,
    private report: (error: unknown, target: PickTarget) => Error,
    /** Tells the host each end after the work that ended the pick. */
    readonly ends = new PickEndDelivery(events),
  ) {}
  get activating(): boolean {
    return !this.active && this.pending !== undefined;
  }
  get target(): PickTarget | undefined {
    return this.requested;
  }
  start(
    activate: (valid: () => boolean) => Promise<void | (() => void)>,
    target: PickTarget = "instance",
  ): Promise<void> {
    if (this.requested && this.requested !== target) {
      this.end({ reason: "cancelled" });
      this.ends.deliver();
    }
    if (this.active) return Promise.resolve();
    if (this.pending) return this.pending;
    this.requested = target;
    const epoch = ++this.epoch;
    this.taken = () => {
      if (epoch === this.epoch) this.end({ reason: "cancelled" });
    };
    const cancellation = new AbortController();
    this.cancellation = cancellation;
    const valid = () => this.available() && epoch === this.epoch;
    const cancelled = new Promise<never>((_resolve, reject) =>
      cancellation.signal.addEventListener(
        "abort",
        () => reject(cancellation.signal.reason),
        { once: true },
      ),
    );
    const pending = Promise.race([activate(valid), cancelled])
      .then((onActivated) => {
        if (!valid()) throw new ObsoleteInspection();
        return onActivated;
      })
      .catch(async (error) => {
        if (error instanceof ObsoleteInspection) throw error;
        if (valid()) {
          await this.off(true);
          throw this.report(error, target);
        }
        throw this.report(
          cancellation.signal.aborted
            ? cancellation.signal.reason
            : new ObsoleteInspection(),
          target,
        );
      })
      .then((onActivated) => {
        if (!valid()) throw new ObsoleteInspection();
        this.active = true;
        onActivated?.();
        this.events().onPickStart?.();
      });
    this.pending = pending;
    const settled = () => {
      if (this.pending === pending) {
        this.pending = undefined;
        if (!this.active) this.requested = undefined;
      }
    };
    void pending.then(settled, settled);
    return pending;
  }
  /**
   * Reserve the one selection of the active pick for a click while the host
   * handles the click, so that a click that the host causes meanwhile
   * selects nothing. Undefined when the click selects nothing itself, when
   * no pick is active, or when another click holds the reservation until its
   * `release`.
   */
  reserveSelection(
    selection: PickSelection | undefined,
  ): { selection: PickSelection; release(): void } | undefined {
    if (!selection || !this.active || this.reserved === this.epoch)
      return undefined;
    const epoch = this.epoch;
    this.reserved = epoch;
    return {
      selection,
      release: () => {
        if (this.reserved === epoch) this.reserved = undefined;
      },
    };
  }
  end(event?: PickEnd, cause: unknown = new ObsoleteInspection()): void {
    if (!this.active && !this.pending) return;
    this.epoch++;
    this.cancellation?.abort(cause);
    this.cancellation = undefined;
    this.pending = undefined;
    this.requested = undefined;
    const active = this.active;
    this.active = false;
    // New usage that ends a start fails it. Every other end is a cancel.
    void this.off(!active && event?.reason === "evidence");
    if (active && event && this.available()) this.ends.queue(event);
  }
}
