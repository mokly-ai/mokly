import type {
  MoklyViewerHandle,
  StagePointer,
  StageSelection,
  StageView,
  StageViewEvent,
} from "@mokly/viewer";

import type { PresenceLocation, PresenceMessage } from "../api/types";
import type { LiveClient, LiveState } from "../data/live-client";

import { arrivals, inOrder } from "./arrivals";
import type { Arrival } from "./arrivals";
import { personColor } from "./colors";
import type { Follow, ReaderSide } from "./follow";
import {
  leaderMoved,
  notFollowing,
  readerMoved,
  socketBack,
  socketDown,
  stageMoved,
  startFollow,
} from "./follow";
import { FollowSession } from "./follow-session";
import type { PresenceHost } from "./follow-session";
import { GoToView } from "./go-to";
import { Outbox } from "./outbox";
import type { PresenceClock } from "./outbox";
import { peopleOf } from "./people";
import type { Person } from "./people";
import {
  presenceCursor,
  presenceSelection,
  presenceView,
  samePlace,
} from "./place";
import { applyPresence, emptyRoster } from "./roster";
import { PresenceSnapshots, leaderChanged } from "./snapshots";

/** Where the reader is, as the page says. */
export interface ReaderPlace {
  /** The publication that the stage shows, which the frame anchors name. */
  publication: string | undefined;
  /** The place that `location` sends; null when it names no publication. */
  location: PresenceLocation | null;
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
  /** The bar's order of the people, which outlasts a short absence. */
  private order: readonly Arrival[] = [];
  private people: readonly Person[] = [];
  private socket: LiveState = "down";
  private opened = false;
  private failed = false;
  private listing = false;
  private page: ReaderPlace | undefined;
  private section = false;
  /** The reader's last stage view, which Go to keeps. */
  private view: StageView | null = null;
  private readonly kept = new GoToView();
  private readonly shown = new PresenceSnapshots();
  private readonly outbox: Outbox;
  private readonly following: FollowSession;
  private leave: (() => void) | undefined;

  constructor(private readonly options: PresenceOptions) {
    this.outbox = new Outbox(
      (event) => options.live.send(options.projectId, event),
      options.clock,
    );
    this.following = new FollowSession(
      options.clock.later,
      (id) => this.people.find((person) => person.id === id),
      () => this.refresh(),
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
    if (!visible()) this.outbox.hidden();
    this.leave = () => {
      leaveLive();
      stopWatching();
      this.outbox.dispose();
    };
  }

  /**
   * No page of the project holds the presence: the reader left its pages.
   * Follow ends with the move that it keeps for a page, Go to keeps no view,
   * and the tab keeps no place to send again. The socket and the people stay.
   */
  idle() {
    this.page = undefined;
    this.section = false;
    this.kept.drop();
    this.following.set(notFollowing);
    this.outbox.away();
    this.refresh();
  }

  /** Leave the project's presence. */
  stop() {
    this.idle();
    this.leave?.();
    this.leave = undefined;
  }

  readonly subscribe = this.shown.subscribe;

  readonly bar = this.shown.bar;

  readonly canvas = this.shown.canvas;

  /** The reader's page shows a place; undefined while it resolves one. */
  place(next: ReaderPlace | undefined) {
    const before = this.page?.location;
    this.page = next;
    this.outbox.place(next?.location);
    const after = next?.location;
    this.kept.placed(after);
    const moved =
      after === undefined ||
      before === undefined ||
      before === null ||
      after === null ||
      !samePlace(before, after);
    if (moved) this.section = false;
    if (after !== undefined && moved)
      this.following.run(readerMoved(...this.step()));
    this.refresh();
  }

  /**
   * Let a page open places, also the one that Follow keeps for the next page;
   * returns the function that detaches it.
   */
  attach(host: PresenceHost): () => void {
    return this.following.attach(host);
  }

  /** The viewer's handle, which sets the views of Follow and Go to. */
  readonly stage = (handle: MoklyViewerHandle | null) => {
    this.following.stage(handle);
    this.section = false;
  };

  readonly stagePointer = (pointer: StagePointer | null) => {
    const publication = this.page?.publication;
    this.outbox.pointer(
      publication === undefined ? null : presenceCursor(pointer, publication),
    );
  };

  readonly stageViewChange = (event: StageViewEvent) => {
    const { view, reader } = event;
    const publication = this.page?.publication;
    this.outbox.stageView(
      publication === undefined ? null : presenceView(view, publication),
    );
    this.view = view;
    this.section = view !== null;
    const kept = this.kept.viewed(event, this.page?.location);
    if (kept) this.following.keep(kept);
    const [follow, leader, side] = this.step();
    this.following.run(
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

  /** Open the place of a person once, keeping the reader's own view. */
  goTo(person: string) {
    const place = this.people.find(({ id }) => id === person)?.location;
    if (place) this.kept.open(place, this.page?.location, this.view);
    else this.kept.drop();
    const commands = place
      ? [{ kind: "navigate" as const, location: place }]
      : [];
    this.following.run({ follow: notFollowing, commands });
    this.refresh();
  }

  /** Follow a person whose place names a publication. */
  startFollowing(person: string) {
    const leader = this.people.find(({ id }) => id === person);
    if (!leader?.location) return;
    this.kept.drop();
    this.following.run(startFollow(leader, this.side()));
    this.refresh();
  }

  stopFollowing() {
    this.following.set(notFollowing);
    this.refresh();
  }

  private changed(state: LiveState) {
    this.socket = state;
    this.failed = false;
    if (state === "up") {
      this.opened = true;
      this.listing = true;
      this.outbox.opened();
    } else this.following.set(socketDown(this.following.state));
    this.refresh();
  }

  private failedOpen() {
    this.failed = true;
    this.refresh();
  }

  private hear(message: PresenceMessage) {
    const before = this.following.leader();
    this.roster = applyPresence(this.roster, message);
    const listed = peopleOf(this.roster, this.options.reader);
    const users = listed.map(({ id }) => id);
    this.order = arrivals(this.order, users, this.options.clock.now());
    this.people = inOrder(listed, this.order);
    if (message.type === "presence" && this.listing) {
      this.listing = false;
      this.following.run(socketBack(...this.step()));
    } else if (leaderChanged(before, this.following.leader()))
      this.following.run(leaderMoved(...this.step()));
    this.refresh();
  }

  private side(): ReaderSide {
    return { place: this.page?.location, section: this.section };
  }

  private step(): [Follow, Person | undefined, ReaderSide] {
    return [this.following.state, this.following.leader(), this.side()];
  }

  private refresh() {
    const followed = this.following.followed();
    this.shown.update(this.roster, this.people, {
      reconnecting: this.opened && this.socket === "down" && this.failed,
      following: followed && { ...followed, color: personColor(followed.id) },
      publication: this.page?.publication,
    });
  }
}
