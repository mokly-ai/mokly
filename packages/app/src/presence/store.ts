import type {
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
  openingOf,
  socketBack,
  socketDown,
  stageMoved,
  startFollow,
} from "./follow";
import { navigated, readerMoved } from "./follow-reader";
import { FollowSession } from "./follow-session";
import type { PresenceHost, PresenceStage } from "./follow-session";
import { GoToView } from "./go-to";
import { Outbox } from "./outbox";
import type { PresenceClock } from "./outbox";
import { peopleOf } from "./people";
import type { Person } from "./people";
import {
  noPlace,
  presenceCursor,
  presenceSelection,
  presenceView,
  samePage,
  sameTarget,
  shownPlace,
} from "./place";
import type { ReaderPlace } from "./place";
import { applyPresence, emptyRoster } from "./roster";
import { PresenceSnapshots, leaderChanged } from "./snapshots";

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
  /** The navigation that brought the reader to the page. */
  private navigation: string | undefined;
  /**
   * The last place that a page reported, which a page that resolves can show
   * again. Undefined after Follow starts on a page that has reported none, until
   * the reader's tab goes to another page.
   */
  private reported: ReaderPlace | undefined;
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

  /**
   * Where the reader's page is, undefined while it resolves, and the navigation
   * that brought the reader there.
   */
  place(after: ReaderPlace | undefined, navigation?: string) {
    const before = this.page;
    const left = navigation !== this.navigation;
    if (left) {
      this.following.set(
        navigated(this.following.state, this.navigation, navigation),
      );
      this.reported ??= noPlace;
    }
    this.page = after;
    this.navigation = navigation;
    this.outbox.place(shownPlace(after));
    this.kept.placed(after);
    const moved = !samePage(before, after);
    if (moved) this.section = false;
    if (after !== undefined && moved) {
      const stays =
        this.reported === undefined || sameTarget(this.reported, after);
      this.reported = after;
      this.following.run(readerMoved(...this.step(), stays));
    }
    this.refresh();
  }

  /** The place that the reader's stage shows, as `location` sends it. */
  private get location(): PresenceLocation | null | undefined {
    return shownPlace(this.page);
  }

  /**
   * Let a page open places, also the one that Follow keeps for the next page;
   * returns the function that detaches it.
   */
  attach(host: PresenceHost): () => void {
    return this.following.attach(host);
  }

  /** The viewer's handle, which sets the views of Follow and Go to. */
  readonly stage = (handle: PresenceStage | null) => {
    this.following.stage(handle);
    this.section = false;
  };

  readonly stagePointer = (pointer: StagePointer | null) => {
    const at = this.location;
    this.outbox.pointer(at ? presenceCursor(pointer, at) : null);
  };

  readonly stageViewChange = (event: StageViewEvent) => {
    const { view, reader } = event;
    const at = this.location;
    this.outbox.stageView(at ? presenceView(view, at) : null);
    this.view = view;
    this.section = view !== null;
    const kept = this.kept.viewed(event, at);
    if (kept) this.following.keep(kept);
    const [follow, leader, side] = this.step();
    this.following.run(
      stageMoved(follow, { shows: view !== null, reader }, leader, side),
    );
    this.refresh();
  };

  readonly stageSelectionChange = (selection: StageSelection | null) => {
    const at = this.location;
    this.outbox.stageSelection(at ? presenceSelection(selection, at) : null);
  };

  /** Open the place of a person once, keeping the reader's own view. */
  goTo(person: string) {
    const place = this.people.find(({ id }) => id === person)?.location;
    if (place) this.kept.open(place, this.location, this.view);
    else this.kept.drop();
    const commands = place
      ? [{ kind: "navigate" as const, ...openingOf(place) }]
      : [];
    this.following.run({ follow: notFollowing, commands });
    this.refresh();
  }

  /**
   * Follow a person whose place names their screens. The list is old while the
   * socket is down, and until the first list of the open socket arrives.
   */
  startFollowing(person: string) {
    const leader = this.people.find(({ id }) => id === person);
    if (!leader?.location) return;
    this.kept.drop();
    this.reported = this.page;
    const old = this.socket === "down" || this.listing;
    this.following.run(startFollow(leader, this.side(), old));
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
    const { page: place, navigation, section } = this;
    return { place, navigation, section };
  }

  private step(): [Follow, Person | undefined, ReaderSide] {
    return [this.following.state, this.following.leader(), this.side()];
  }

  private refresh() {
    const followed = this.following.followed();
    this.shown.update(this.roster, this.people, {
      reconnecting: this.opened && this.socket === "down" && this.failed,
      following: followed && { ...followed, color: personColor(followed.id) },
      location: this.location,
    });
  }
}
