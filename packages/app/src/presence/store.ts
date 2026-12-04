import type {
  MoklyViewerHandle,
  StagePointer,
  StageSelection,
  StageViewEvent,
} from "@mokly/viewer";

import type { PresenceLocation, PresenceMessage } from "../api/types";
import type { LiveClient, LiveState } from "../data/live-client";

import type { Follow, FollowStep, ReaderSide } from "./follow";
import {
  leaderMoved,
  notFollowing,
  readerMoved,
  socketBack,
  socketDown,
  stageMoved,
  startFollow,
} from "./follow";
import { Outbox } from "./outbox";
import type { PresenceClock } from "./outbox";
import { canvasOf, emptyCanvas, peopleOf } from "./people";
import type { Person } from "./people";
import {
  presenceCursor,
  presenceSelection,
  presenceView,
  samePlace,
  stageView,
} from "./place";
import { applyPresence, emptyRoster } from "./roster";
import {
  barSnapshot,
  canvasSnapshot,
  emptyBar,
  leaderChanged,
} from "./snapshots";
import type { PresenceBar } from "./snapshots";

/** Where the reader is, as the page says. */
export interface ReaderPlace {
  /** The publication that the stage shows, which the frame anchors name. */
  publication: string | undefined;
  /** The place that `location` sends; null when it names no publication. */
  location: PresenceLocation | null;
}

/** What a page does for presence: open a person's place. */
export interface PresenceHost {
  navigate: (location: PresenceLocation) => void;
}

export interface PresenceOptions {
  projectId: string;
  /** The reader's user ID; presence shows nothing of the reader's own tabs. */
  reader: string;
  live: Pick<LiveClient, "subscribe" | "send">;
  clock: PresenceClock;
  visible: () => boolean;
  onVisibilityChange: (update: () => void) => () => void;
}

/**
 * One project's presence for one reader: the other people, their pointers
 * and selections, what the reader's tab sends, and whom the reader follows.
 * The bar and the canvas read it through `bar` and `canvas`, which keep
 * their identity until what they show changes.
 */
export class ProjectPresence {
  private roster = emptyRoster;
  private people: readonly Person[] = [];
  private socket: LiveState = "down";
  private opened = false;
  private failed = false;
  private listing = false;
  private follow: Follow = notFollowing;
  private page: ReaderPlace | undefined;
  private section = false;
  private host: PresenceHost | undefined;
  private queued: PresenceLocation | undefined;
  private handle: MoklyViewerHandle | null = null;
  private barShown: PresenceBar = emptyBar;
  private canvasShown = emptyCanvas;
  private readonly listeners = new Set<() => void>();
  private readonly outbox: Outbox;
  private leave: (() => void) | undefined;

  constructor(private readonly options: PresenceOptions) {
    this.outbox = new Outbox(
      (event) => options.live.send(options.projectId, event),
      options.clock,
    );
  }

  /** Take part in the project's presence. */
  start() {
    if (this.leave) return;
    const { live, projectId, visible, onVisibilityChange } = this.options;
    const leaveLive = live.subscribe(projectId, {
      onState: (state) => this.changed(state),
      onPresence: (message) => this.hear(message),
      onFailedOpen: () => this.failedOpen(),
    });
    const stopWatching = onVisibilityChange(() => {
      if (visible()) this.outbox.shown();
      else this.outbox.hidden();
    });
    this.leave = () => {
      leaveLive();
      stopWatching();
      this.outbox.dispose();
    };
  }

  /** Leave the project's presence. */
  stop() {
    this.leave?.();
    this.leave = undefined;
  }

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  readonly bar = () => this.barShown;

  readonly canvas = () => this.canvasShown;

  /** The reader's page shows a place; undefined while it resolves one. */
  place(next: ReaderPlace | undefined) {
    const before = this.page?.location;
    this.page = next;
    this.outbox.place(next?.location);
    const after = next?.location;
    const moved =
      after === undefined ||
      before === undefined ||
      before === null ||
      after === null ||
      !samePlace(before, after);
    if (moved) this.section = false;
    if (after !== undefined && moved) this.run(readerMoved(...this.step()));
    this.refresh();
  }

  /** Let a page open places; returns the function that detaches it. */
  attach(host: PresenceHost): () => void {
    this.host = host;
    const queued = this.queued;
    this.queued = undefined;
    if (queued) host.navigate(queued);
    return () => {
      if (this.host === host) this.host = undefined;
    };
  }

  /** The viewer's handle, which sets the view that Follow takes. */
  readonly stage = (handle: MoklyViewerHandle | null) => {
    this.handle = handle;
    this.section = false;
  };

  readonly stagePointer = (pointer: StagePointer | null) => {
    const publication = this.page?.publication;
    this.outbox.pointer(
      publication === undefined ? null : presenceCursor(pointer, publication),
    );
  };

  readonly stageViewChange = ({ view, reader }: StageViewEvent) => {
    const publication = this.page?.publication;
    this.outbox.stageView(
      publication === undefined ? null : presenceView(view, publication),
    );
    this.section = view !== null;
    const [follow, leader, side] = this.step();
    this.run(
      stageMoved(follow, { shows: view !== null, reader }, leader, side),
    );
    this.refresh();
  };

  readonly stageSelectionChange = (selection: StageSelection | null) => {
    const publication = this.page?.publication;
    this.outbox.stageSelection(
      publication === undefined
        ? null
        : presenceSelection(selection, publication),
    );
  };

  /** Open the place of a person once. */
  goTo(person: string) {
    const place = this.people.find(({ id }) => id === person)?.location;
    const commands = place
      ? [{ kind: "navigate" as const, location: place }]
      : [];
    this.run({ follow: notFollowing, commands });
    this.refresh();
  }

  /** Follow a person whose place names a publication. */
  startFollowing(person: string) {
    const leader = this.people.find(({ id }) => id === person);
    if (!leader?.location) return;
    this.run(startFollow(leader, this.side()));
    this.refresh();
  }

  stopFollowing() {
    this.follow = notFollowing;
    this.refresh();
  }

  private changed(state: LiveState) {
    this.socket = state;
    this.failed = false;
    if (state === "up") {
      this.opened = true;
      this.listing = true;
      this.outbox.opened();
    } else this.follow = socketDown(this.follow);
    this.refresh();
  }

  private failedOpen() {
    this.failed = true;
    this.refresh();
  }

  private hear(message: PresenceMessage) {
    const before = this.leader();
    this.roster = applyPresence(this.roster, message);
    this.people = peopleOf(this.roster, this.options.reader);
    if (message.type === "presence" && this.listing) {
      this.listing = false;
      this.run(socketBack(...this.step()));
    } else if (leaderChanged(before, this.leader()))
      this.run(leaderMoved(...this.step()));
    this.refresh();
  }

  private leader(): Person | undefined {
    const follow = this.follow;
    if (follow.kind === "off") return undefined;
    return this.people.find(({ id }) => id === follow.leader);
  }

  private side(): ReaderSide {
    return { place: this.page?.location, section: this.section };
  }

  private step(): [Follow, Person | undefined, ReaderSide] {
    return [this.follow, this.leader(), this.side()];
  }

  private run(step: FollowStep) {
    this.follow = step.follow;
    for (const command of step.commands) {
      if (command.kind === "view")
        this.handle?.setStageView(stageView(command.view));
      else if (this.host) this.host.navigate(command.location);
      else this.queued = command.location;
    }
  }

  private refresh() {
    const reconnecting = this.opened && this.socket === "down" && this.failed;
    const bar = barSnapshot(this.barShown, this.people, {
      reconnecting,
      following: this.leader()?.id,
    });
    // While the channel reconnects, the canvas draws no pointer and no
    // selection, and the catalogue keeps the people's last places.
    const roster = reconnecting ? emptyRoster : this.roster;
    const canvas = canvasSnapshot(
      this.canvasShown,
      canvasOf(roster, bar.people, this.page?.publication),
    );
    if (bar === this.barShown && canvas === this.canvasShown) return;
    this.barShown = bar;
    this.canvasShown = canvas;
    for (const listener of this.listeners) listener();
  }
}
