import type { MoklyViewerHandle, StageView } from "@mokly/viewer";

import type { PresenceLocation } from "../api/types";

import type { Follow, FollowStep } from "./follow";
import {
  absenceEnded,
  absenceMs,
  attached,
  notFollowing,
  queue,
  waitsForLeader,
} from "./follow";
import type { PresenceClock } from "./outbox";
import type { Person } from "./people";
import { stageView } from "./place";

/**
 * The part of the viewer's handle that presence uses: it sets the views of
 * Follow and Go to. A new method of the handle then changes no presence code
 * and no test double.
 */
export type PresenceStage = Pick<MoklyViewerHandle, "setStageView">;

/**
 * What a page does for presence: open a person's place, as the navigation of
 * the given ID.
 */
export interface PresenceHost {
  navigate: (location: PresenceLocation, navigation: string) => void;
}

/**
 * Follow as it runs in the reader's tab: its state, its wait for a person
 * whose tabs all left the reader's list, the page that opens the places of
 * Follow and Go to, and the stage that takes their views.
 */
export class FollowSession {
  private follow: Follow = notFollowing;
  private cancelWait: (() => void) | undefined;
  private host: PresenceHost | undefined;
  private handle: PresenceStage | null = null;

  constructor(
    private readonly later: PresenceClock["later"],
    /** The person of a user ID, while the reader's list holds them. */
    private readonly person: (id: string) => Person | undefined,
    /** The wait for an absent person ended Follow. */
    private readonly ended: () => void,
  ) {}

  get state(): Follow {
    return this.follow;
  }

  /** The person whom the reader follows, while the reader's list holds them. */
  leader(): Person | undefined {
    const follow = this.follow;
    return follow.kind === "off" ? undefined : this.person(follow.leader);
  }

  /**
   * Whom the reader follows, for as long as Follow lasts: the person's user ID
   * and name, the name of their tab while the reader's list holds one, and
   * else the name that Follow kept.
   */
  followed(): { id: string; name: string } | undefined {
    const follow = this.follow;
    if (follow.kind === "off") return undefined;
    const name = this.person(follow.leader)?.name ?? follow.name;
    return { id: follow.leader, name };
  }

  /** Take Follow's next state, and wait for an absent person while it does. */
  set(next: Follow) {
    this.follow = next;
    if (!waitsForLeader(next)) {
      this.cancelWait?.();
      this.cancelWait = undefined;
      return;
    }
    this.cancelWait ??= this.later(absenceMs, () => {
      this.cancelWait = undefined;
      this.set(absenceEnded(this.follow));
      this.ended();
    });
  }

  /**
   * Take a step: Follow's next state, then each place to open and each view
   * to set. Without a page, Follow keeps the newest place for the next one.
   */
  run(step: FollowStep) {
    this.set(step.follow);
    for (const command of step.commands) {
      if (command.kind === "view")
        this.handle?.setStageView(stageView(command.view));
      else if (this.host)
        this.host.navigate(command.location, command.navigation);
      else this.set(queue(this.follow, command));
    }
  }

  /**
   * Let a page open places, also the one that Follow keeps for the next page;
   * returns the function that detaches it.
   */
  attach(host: PresenceHost): () => void {
    this.host = host;
    this.run(attached(this.follow));
    return () => {
      if (this.host === host) this.host = undefined;
    };
  }

  /** The viewer's handle, which sets the views of Follow and Go to. */
  stage(handle: PresenceStage | null) {
    this.handle = handle;
  }

  /**
   * Give the stage back a view of the reader's own, as Go to keeps it. The
   * stage takes it only where it shows the view's frame, and otherwise stays
   * in Fit; the person's views of Follow keep the stage's zoom-only fallback.
   */
  keep(view: StageView) {
    this.handle?.setStageView(view, { exactFrame: true });
  }
}
