import type { StageView, StageViewEvent } from "@mokly/viewer";

import type { PresenceLocation } from "../api/types";

import { samePlace } from "./place";
import type { ReaderPlace } from "./place";

/** A Go to that keeps the reader's own zoom and pan at its place. */
interface GoingTo {
  /** The place that Go to opens. */
  place: PresenceLocation;
  /** The reader's view when they chose Go to. */
  view: StageView;
}

/**
 * The reader's own view across one Go to. Go to keeps the reader's last view
 * when the reader's page shows another place. Once the stage shows a section
 * at the place, it gets that view back, unless the reader moved the view
 * first, and it takes the view only where it shows the view's frame. The
 * viewer checks the frames that it shows, also in the compact layout and
 * under the Frames filter, which the app cannot see. Otherwise the canvas
 * opens the place as it opens any entry.
 */
export class GoToView {
  private going: GoingTo | undefined;

  /** Go to opens a place, from the reader's place and last view. */
  open(
    place: PresenceLocation,
    reader: PresenceLocation | null | undefined,
    view: StageView | null,
  ) {
    const kept = view !== null && !(reader && samePlace(reader, place));
    this.going = kept ? { place, view } : undefined;
  }

  /** Forget the view: Follow started, or the reader left the pages. */
  drop() {
    this.going = undefined;
  }

  /**
   * The page shows or opens a place: one other than Go to's, or no screens,
   * drops the view. The view waits while the live screens of Go to's place
   * start.
   */
  placed(page: ReaderPlace | undefined) {
    const going = this.going;
    if (going === undefined || page === undefined) return;
    if (page.kind === "absent" || !samePlace(page.place, going.place))
      this.drop();
  }

  /**
   * The stage reported a view while the page shows `place`. A move of the
   * reader's own drops the kept view. The first section at Go to's place
   * returns it, for the stage to take.
   */
  viewed(
    { view, reader }: StageViewEvent,
    place: PresenceLocation | null | undefined,
  ): StageView | undefined {
    const going = this.going;
    if (going === undefined) return undefined;
    if (reader) this.drop();
    if (reader || view === null || !place || !samePlace(place, going.place))
      return undefined;
    this.drop();
    return going.view;
  }
}
