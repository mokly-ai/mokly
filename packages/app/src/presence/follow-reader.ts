import { catchUp, notFollowing, openingOf, unchanged } from "./follow";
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
  from: string | undefined,
  navigation: string | undefined,
): Follow {
  if (follow.kind === "off") return follow;
  const index = openedBy(follow, navigation);
  if (index >= 0)
    return { ...follow, own: false, opening: follow.opening.slice(index) };
  // The entry that the reader left is not Follow's any more, so Forward to it
  // is the reader's own.
  const opening = follow.opening.map((next) =>
    next.navigation === from ? openingOf(next.location) : next,
  );
  return { ...follow, own: true, opening };
}

/**
 * The reader's page shows another place, or opens one while its live screens
 * start.
 *
 * On the page of a navigation that Follow made, the places that Follow opened
 * after it are still on their way, and so is one that the page opens. The last
 * one caught up when it shows the place that Follow asked for, and the reader
 * then catches up with any move that the person made meanwhile. Any other new
 * place stops following, so that Follow does not open the same page again and
 * again.
 *
 * On any other page, a place other than the reader's last one stops following.
 * A page that `stays` there, such as after a failed read, keeps Follow, unless
 * the reader opened it to leave a page that Follow opens. So does the person's
 * own place, on a page that the reader did not open.
 */
export function readerMoved(
  follow: Follow,
  leader: Person | undefined,
  reader: ReaderSide,
  stays: boolean,
): FollowStep {
  const page = reader.place;
  if (follow.kind === "off" || page === undefined) return unchanged(follow);
  if (page.kind === "absent") return unchanged(notFollowing);
  const { place } = page;
  const index = openedBy(follow, reader.navigation);
  const theirs = leader?.location != null && samePlace(place, leader.location);
  const waits = follow.opening.length > 0;
  if (index >= 0) {
    const opening = follow.opening.slice(index + 1);
    if (opening.length > 0) return unchanged({ ...follow, opening });
    if (!samePlace(place, follow.opening[index].location))
      return unchanged(notFollowing);
  } else {
    const keeps = follow.own ? stays && !waits : stays || theirs;
    if (!keeps) return unchanged(notFollowing);
    if (waits) return unchanged(follow);
  }
  const back = { ...follow, own: false };
  if (page.kind === "pending") return unchanged(back);
  const arrived = { ...back, opening: [] };
  return leader && !follow.paused
    ? catchUp(arrived, leader, reader)
    : unchanged(arrived);
}
