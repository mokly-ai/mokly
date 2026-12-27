import type { StageView } from "@mokly/viewer";

import type {
  ClientEvent,
  Participant,
  PresenceFrame,
  PresenceLocation,
  PresenceMessage,
  PresenceView,
} from "../../api/types";
import type { LiveSubscription } from "../../data/live-client";
import type { PresenceStage } from "../../presence/follow-session";
import type { PresenceClock } from "../../presence/outbox";
import { ProjectPresence } from "../../presence/store";
import type { PresenceOptions } from "../../presence/store";

import { ReaderTab } from "./reader-tab";

/** The reader of each presence test, and the commit their page shows. */
export const reader = "reader";
export const commit = "a".repeat(40);
export const otherCommit = "b".repeat(40);
const branch = "feature/checkout";

/**
 * A tab's time that only a test moves: `tick` runs every timer that is due,
 * then every animation frame that was asked for, unless `painting` is off.
 */
export class TestClock implements PresenceClock {
  time = 1_000;
  /** Whether frames run. A browser runs none in a hidden tab. */
  painting = true;
  /** Whether a timer drops the fraction of its wait, as a browser's does. */
  wholeWaits = false;
  private frames = new Set<() => void>();
  private timers = new Set<{ at: number; run: () => void }>();

  now = () => this.time;

  frame = (run: () => void) => {
    const entry = () => run();
    this.frames.add(entry);
    return () => {
      this.frames.delete(entry);
    };
  };

  later = (delayMs: number, run: () => void) => {
    const wait = this.wholeWaits ? Math.trunc(delayMs) : delayMs;
    const timer = { at: this.time + wait, run };
    this.timers.add(timer);
    return () => {
      this.timers.delete(timer);
    };
  };

  /** Move the time on, run each due timer, then the next animation frame. */
  tick(ms = 16) {
    this.time += ms;
    for (const timer of [...this.timers])
      if (timer.at <= this.time) {
        this.timers.delete(timer);
        timer.run();
      }
    if (!this.painting) return;
    const frames = [...this.frames];
    this.frames.clear();
    for (const frame of frames) frame();
  }
}

/** A frame of a commit or branch in presence. */
export function frame(
  screenPath = "specs/home",
  from: string | null = commit,
  on = branch,
): PresenceFrame {
  return {
    branch: on,
    commit: from,
    screenPath,
    viewport: "desktop",
    colorScheme: "light",
  };
}

/** A place on one screen. */
export function place(
  screenPath: string | null = "specs/home",
  from: string | null = commit,
  extra: Partial<PresenceLocation> = {},
): PresenceLocation {
  return {
    branch,
    commit: from,
    pullRequest: null,
    screenPath,
    viewport: "both",
    colorScheme: "light",
    ...extra,
  };
}

/** A view of one screen at a zoom. */
export function view(
  zoom: number,
  screenPath = "specs/home",
  from: string | null = commit,
): PresenceView {
  return { zoom, frame: frame(screenPath, from), x: 100, y: 80 };
}

/** One tab of a person. */
export function tab(
  connection: string,
  user: string,
  kept: Partial<Participant> = {},
): Participant {
  return {
    connection,
    user,
    kind: "person",
    name: user === "maya" ? "Maya Chen" : user === "sam" ? "Sam" : user,
    location: null,
    view: null,
    selection: null,
    ...kept,
  };
}

/** A view that presence set, and whether it asked for its exact frame. */
export interface SetView {
  view: StageView;
  exactFrame: boolean;
}

/**
 * A viewer handle that keeps each view that presence sets, and each view with
 * whether it asked the stage to take it only where it shows its frame.
 */
function stageHandle(views: StageView[], set: SetView[]): PresenceStage {
  return {
    setStageView: (view, options) => {
      views.push(view);
      set.push({ view, exactFrame: options?.exactFrame === true });
    },
  };
}

/**
 * A live client of one project that a test opens, drops and answers. It keeps
 * each event that goes while its socket is open, and when the event went.
 */
export function testLive(clock: TestClock) {
  const sent: ClientEvent[] = [];
  /** When each event went, in the clock's time. */
  const sentAt: number[] = [];
  let open = false;
  let subscription: LiveSubscription | undefined;
  const live: PresenceOptions["live"] = {
    subscribe: (_projectId, next) => {
      subscription = next;
      next.onState?.("down");
      return () => {
        subscription = undefined;
      };
    },
    send: (_projectId, event) => {
      if (!open) return false;
      sent.push(event);
      sentAt.push(clock.time);
      return true;
    },
  };
  const connect = () => {
    open = true;
    subscription?.onState?.("up");
  };
  return {
    live,
    sent,
    sentAt,
    /** Whether presence still listens to the project's socket. */
    listened: () => subscription !== undefined,
    /** The socket opens, before the server sends its list. */
    connect,
    /** The socket opens, and the server sends its list. */
    open: (...participants: Participant[]) => {
      connect();
      subscription?.onPresence?.({ type: "presence", participants });
    },
    drop: () => {
      open = false;
      subscription?.onState?.("down");
    },
    failOpen: () => {
      subscription?.onFailedOpen?.();
    },
    hear: (message: PresenceMessage) => {
      subscription?.onPresence?.(message);
    },
  };
}

/**
 * One project's presence for the reader, on a live client that a test opens,
 * drops and answers, with a page that keeps each place that presence opens
 * and a stage that keeps each view that it sets.
 */
export function presenceFixture() {
  const clock = new TestClock();
  const socket = testLive(clock);
  const views: StageView[] = [];
  const set: SetView[] = [];
  const visibility = new EventTarget();
  let visible = true;
  const presence = new ProjectPresence({
    projectId: "project",
    reader,
    clock,
    live: socket.live,
    visible: () => visible,
    onVisibilityChange: (update) => {
      visibility.addEventListener("visibilitychange", update);
      return () => visibility.removeEventListener("visibilitychange", update);
    },
  });
  presence.start();
  const page = new ReaderTab(presence);
  const detach = presence.attach({ navigate: page.navigate });
  presence.stage(stageHandle(views, set));
  const turn = (shown: boolean) => {
    visible = shown;
    visibility.dispatchEvent(new Event("visibilitychange"));
  };
  return {
    presence,
    clock,
    sent: socket.sent,
    sentAt: socket.sentAt,
    navigations: page.navigations,
    /** The navigation of each place that presence asked the page to open. */
    asked: page.asked,
    views,
    /** Each view that presence set, with whether it asked for its frame. */
    set,
    connect: socket.connect,
    open: socket.open,
    drop: socket.drop,
    failOpen: socket.failOpen,
    hear: socket.hear,
    /** The reader's page goes, as between two routes, and opens nothing. */
    detach,
    hide: () => turn(false),
    show: () => turn(true),
    /** The reader's page shows a screen of a commit or branch. */
    at(
      screenPath: string | null = "specs/home",
      from: string | null = commit,
      extra?: Partial<PresenceLocation>,
    ) {
      page.report("ready", place(screenPath, from, extra));
    },
    /** The reader's page opens a place while its live screens start. */
    opens(target: PresenceLocation) {
      page.report("pending", target);
    },
    loads: page.loads,
    leaves: page.leaves,
    goesBack: page.goesBack,
    presses: page.presses,
    keeps: page.keeps,
    /** The reader's stage shows a section, as after an entry opens. */
    shows(zoom = 1, screenPath = "specs/home") {
      presence.stageViewChange({
        view: { zoom, frame: { screenPath, colorScheme: "light" }, x: 0, y: 0 },
        reader: false,
      });
    },
  };
}
