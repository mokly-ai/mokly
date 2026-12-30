import type {
  PresenceCursor,
  PresenceEvent,
  PresenceLocation,
  PresenceSelection,
  PresenceView,
} from "../api/types";

import { sameLocation } from "./place";

/** The tab's time, and its ways to run work later. */
export interface PresenceClock {
  /** The current time in milliseconds. */
  now: () => number;
  /** Run once at the next animation frame; returns the function that cancels. */
  frame: (run: () => void) => () => void;
  /** Run once after a wait; returns the function that cancels. */
  later: (delayMs: number, run: () => void) => () => void;
}

/** The least time between two sends of one kind: at most 30 in a second. */
export const sendSpacingMs = 1000 / 30;

/**
 * One kind that the tab sends often: the newest value waits for the next
 * animation frame, so at most one goes for each frame, and for the spacing
 * since the last send, so at most 30 go in a second.
 */
class Throttle<T> {
  private pending: { value: T; soon: boolean } | undefined;
  private cancel: (() => void) | undefined;
  private last = Number.NEGATIVE_INFINITY;

  constructor(
    private readonly clock: PresenceClock,
    private readonly send: (value: T) => boolean,
  ) {}

  /**
   * Send the value at the next frame that the spacing allows. A value that
   * replaces one of `soon` goes in its turn, without a frame.
   */
  push(value: T) {
    this.pending = { value, soon: this.pending?.soon ?? false };
    this.cancel ??= this.clock.frame(this.flush);
  }

  /** Send the value as soon as the spacing allows, without a frame. */
  soon(value: T) {
    this.drop();
    this.pending = { value, soon: true };
    this.flush();
  }

  /** Forget a value that has not gone yet. */
  drop() {
    this.cancel?.();
    this.cancel = undefined;
    this.pending = undefined;
  }

  /**
   * Send the value, or wait for the rest of the spacing the way the value
   * waits. A browser's timer can wake before its time, and a hidden tab gets
   * no frame, so a value of `soon` waits for a timer again.
   */
  private readonly flush = () => {
    this.cancel = undefined;
    const pending = this.pending;
    if (!pending) return;
    const wait = this.last + sendSpacingMs - this.clock.now();
    if (wait > 0) {
      this.cancel = pending.soon
        ? this.clock.later(wait, this.flush)
        : this.clock.frame(this.flush);
      return;
    }
    this.pending = undefined;
    if (this.send(pending.value)) this.last = this.clock.now();
  };
}

/**
 * What the reader's tab tells the others of the project about itself. It
 * keeps the reader's place, view and selection, sends each change while the
 * socket is open, and sends all three again when a socket opens. The server
 * keeps no pointer, so a pointer goes only as the reader moves it. A hidden
 * tab sends nothing that makes it the reader's most recently active tab: it
 * keeps its place, and the view of a socket that opened, until it shows.
 */
export class Outbox {
  /** Undefined until a page of the project knows its place. */
  private location: PresenceLocation | null | undefined;
  private view: PresenceView | null = null;
  private selection: PresenceSelection | null = null;
  /** Whether the last pointer that went named a point. */
  private pointing = false;
  private visible = true;
  /** Whether a socket opened while the tab was hidden and has no view yet. */
  private viewOwed = false;
  private readonly views: Throttle<PresenceView | null>;
  private readonly cursors: Throttle<PresenceCursor | null>;

  constructor(
    private readonly send: (event: PresenceEvent) => boolean,
    clock: PresenceClock,
  ) {
    this.views = new Throttle(clock, (view) => send({ type: "view", view }));
    this.cursors = new Throttle(clock, (cursor) => {
      const sent = send({ type: "cursor", cursor });
      if (sent) this.pointing = cursor !== null;
      return sent;
    });
  }

  /**
   * A socket opened: send the place, the view and the selection. A hidden tab
   * sends its place and its view when it shows.
   */
  opened() {
    this.pointing = false;
    this.cursors.drop();
    if (this.visible) {
      if (this.location !== undefined)
        this.send({ type: "location", location: this.location });
      this.viewOwed = false;
      this.views.soon(this.view);
    } else {
      this.views.drop();
      this.viewOwed = true;
    }
    this.send({ type: "selection", selection: this.selection });
  }

  /**
   * The reader's place; undefined while the page resolves it. A hidden tab
   * keeps a new place until it shows.
   */
  place(location: PresenceLocation | null | undefined) {
    if (location === undefined) return;
    if (this.location !== undefined && sameLocation(this.location, location))
      return;
    this.location = location;
    if (this.visible) this.send({ type: "location", location });
  }

  /**
   * The reader left the project's pages: the tab keeps no place to send
   * again, until a page of the project shows one.
   */
  away() {
    this.location = undefined;
  }

  stageView(view: PresenceView | null) {
    this.view = view;
    this.views.push(view);
  }

  stageSelection(selection: PresenceSelection | null) {
    this.selection = selection;
    this.send({ type: "selection", selection });
  }

  pointer(cursor: PresenceCursor | null) {
    this.cursors.push(cursor);
  }

  /** The tab hid: its pointer leaves the others' stages. */
  hidden() {
    this.visible = false;
    if (this.pointing) this.cursors.soon(null);
    else this.cursors.drop();
  }

  /**
   * The tab showed again: its place goes again, so the others take this tab,
   * which the reader looks at, as the reader's most recently active tab, and
   * so does the view that a socket opened without.
   */
  shown() {
    this.visible = true;
    if (this.location !== undefined)
      this.send({ type: "location", location: this.location });
    if (!this.viewOwed) return;
    this.viewOwed = false;
    this.views.soon(this.view);
  }

  dispose() {
    this.views.drop();
    this.cursors.drop();
  }
}
