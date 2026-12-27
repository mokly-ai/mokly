import { catchUp, notFollowing, unchanged } from "./follow";
import type { Follow, Following, FollowStep, ReaderSide } from "./follow";
import type { Person } from "./people";
import { samePlace } from "./place";

/** Where the navigation stands in the places that Follow opens, or -1. */
function openedBy(follow: Following, navigation: string | undefined): number {
  return follow.opening.findIndex((next) => next.navigation === navigation);
}

/**
 * The reader's tab is on the entry of another navigation. One that Follow made
 * leaves the places behind that it opened before. Any other is the reader's
 * own, such as a press on a link or Back, also to a page that Follow opened
 * earlier.
 */
export function navigated(
  follow: Follow,
  navigation: string | undefined,
): Follow {
  if (follow.kind === "off") return follow;
  const index = openedBy(follow, navigation);
  return index === -1
    ? { ...follow, own: true }
    : { ...follow, own: false, opening: follow.opening.slice(index) };
}

/**
 * The reader's page shows another place, opens one while its live screens
 * start, or shows the same place after another navigation.
 *
 * On the page of a navigation that Follow made, a place that the page opens
 * stays on its way, and so do the places that Follow opened after it. The last
 * one caught up when it shows the place that Follow asked for, or the person's
 * own, and the reader then catches up with any move that the person made
 * meanwhile. Any other place stops following, so that Follow does not open the
 * same page again and again.
 *
 * On another page, the reader's own navigation to another place stops
 * following, and so does one that leaves a page that Follow opens. A page that
 * the reader did not open keeps Follow while it `stays` at the reader's place,
 * such as after a failed read, while a page that Follow opened is on its way,
 * and at the person's place.
 */
export function readerMoved(
  follow: Follow,
  leader: Person | undefined,
  reader: ReaderSide,
  { moved, stays }: { moved: boolean; stays: boolean },
): FollowStep {
  const page = reader.place;
  if (follow.kind === "off" || page === undefined) return unchanged(follow);
  if (page.kind === "absent") return unchanged(notFollowing);
  const { place } = page;
  const index = openedBy(follow, reader.navigation);
  const theirs = leader?.location != null && samePlace(place, leader.location);
  const waits = follow.opening.length > 0;
  if (index >= 0) {
    const asked = samePlace(place, follow.opening[index].location) || theirs;
    if (page.kind === "pending" || (!moved && !asked)) return unchanged(follow);
    const opening = follow.opening.slice(index + 1);
    if (opening.length > 0) return unchanged({ ...follow, opening });
    if (!asked) return unchanged(notFollowing);
  } else if (follow.own) {
    if (waits || !stays) return unchanged(notFollowing);
  } else if (waits) return unchanged(follow);
  else if (!stays && !theirs) return unchanged(notFollowing);
  if (!moved) return unchanged(follow);
  const back = { ...follow, own: false };
  if (page.kind === "pending") return unchanged(back);
  const arrived = { ...back, opening: [] };
  return leader && !follow.paused
    ? catchUp(arrived, leader, reader)
    : unchanged(arrived);
}
