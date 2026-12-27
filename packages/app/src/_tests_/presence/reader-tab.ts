import type { PresenceLocation } from "../../api/types";
import { samePlace } from "../../presence/place";
import type { ProjectPresence } from "../../presence/store";

import { place } from "./fixture";

/**
 * The history of the reader's tab, by the navigation of each entry, and what
 * the page of its last entry reports to presence.
 */
export class ReaderTab {
  /** Each place that presence asked the page to open. */
  readonly navigations: PresenceLocation[] = [];
  /** The navigation of each of those places. */
  readonly asked: string[] = [];
  private readonly entries = ["reader-0"];
  /** Whether the page has not shown the place of the last entry. */
  private loading = true;
  private shown: PresenceLocation | undefined;

  constructor(private readonly presence: ProjectPresence) {}

  readonly navigate = (location: PresenceLocation, navigation: string) => {
    this.navigations.push(location);
    this.asked.push(navigation);
  };

  /**
   * The page reports a place. A page that did not load shows it after Follow
   * wrote it in place, else after the reader's own press.
   */
  report(kind: "ready" | "pending", target: PresenceLocation) {
    const { navigations, asked, entries, shown } = this;
    const index = navigations.findLastIndex((at) => samePlace(at, target));
    if (index >= 0 && !entries.includes(asked[index]))
      entries.push(asked[index]);
    else if (!this.loading && !(shown && samePlace(shown, target))) this.own();
    this.shows(kind, target);
  }

  /** The page loads: by default its address again, else what Follow asked. */
  readonly loads = (navigation?: string) => {
    if (navigation !== undefined) this.entries.push(navigation);
    this.loading = true;
    this.presence.place(undefined, this.entries.at(-1));
  };

  /** The reader opens another page, which loads. */
  readonly leaves = () => {
    this.own();
    this.loads();
  };

  /** The reader steps back to the entry before, whose page loads. */
  readonly goesBack = () => {
    this.entries.pop();
    this.loads();
  };

  /** The reader presses a screen of the page that they are on. */
  readonly presses = (screenPath: string) => {
    this.own();
    this.shows("ready", place(screenPath));
  };

  /**
   * The tab goes to an entry of Follow, or of the reader's own, while the page
   * still shows the place that it showed.
   */
  readonly keeps = (navigation?: string) => {
    if (navigation === undefined) this.own();
    else this.entries.push(navigation);
    if (this.shown) this.shows("ready", this.shown);
    this.loading = true;
  };

  /** The reader opens a page of their own, on an entry of its own. */
  private own() {
    this.entries.push("reader-" + String(this.entries.length));
  }

  private shows(kind: "ready" | "pending", target: PresenceLocation) {
    this.loading = false;
    this.shown = target;
    this.presence.place({ kind, place: target }, this.entries.at(-1));
  }
}
