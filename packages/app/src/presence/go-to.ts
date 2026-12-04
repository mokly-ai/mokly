import type { StageView, StageViewEvent } from "@mokly/viewer";

import type { PresenceLocation } from "../api/types";

import { samePlace } from "./place";

/** A Go to that keeps the reader's own zoom and pan at its place. */
interface GoingTo {
  /** The place that Go to opens. */
  place: PresenceLocation;
  /** The reader's view when they chose Go to. */
  view: StageView;
}

/**
 * Whether the stage at a place shows the frame of a view: a frame of the
 * place's screen, in a viewport that the place shows. The app cannot compare
 * the layouts of two sections, so a frame of another screen does not count.
 */
function placeShows(place: PresenceLocation, view: StageView): boolean {
  const { screenPath, viewport } = view.frame;
  return (
    place.screenPath === screenPath &&
    (place.viewport === "both" ||
      viewport === undefined ||
      viewport === place.viewport)
  );
}

/**
 * The reader's own view across one Go to. Go to keeps the reader's last view
 * when the place shows its frame and the reader's page shows another place.
 * The stage takes that view once it shows a section at the place, unless the
 * reader moved the view first. Otherwise the canvas opens the place as it
 * opens any entry.
 */
export class GoToView {
  private going: GoingTo | undefined;

  /** Go to opens a place, from the reader's place and last view. */
  open(
    place: PresenceLocation,
    reader: PresenceLocation | null | undefined,
    view: StageView | null,
  ) {
    const kept =
      view !== null &&
      !(reader && samePlace(reader, place)) &&
      placeShows(place, view);
    this.going = kept ? { place, view } : undefined;
  }

  /** Forget the view: Follow started, or the reader left the pages. */
  drop() {
    this.going = undefined;
  }

  /** The page shows a place: one other than Go to's drops the view. */
  placed(place: PresenceLocation | null | undefined) {
    const going = this.going;
    if (going === undefined || place === undefined) return;
    if (place === null || !samePlace(place, going.place)) this.drop();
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
