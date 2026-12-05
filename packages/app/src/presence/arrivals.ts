import { absenceMs } from "./follow";

/**
 * A person's place in the bar's order: their user ID, and while the reader's
 * list holds no tab of theirs, when it stopped holding one.
 */
export interface Arrival {
  user: string;
  away?: number;
}

/**
 * The bar's order after the reader's list changed to hold the tabs of
 * `users`, in the list's order, at `now`. A person keeps their place while
 * the list holds a tab of theirs, whichever of their tabs comes and goes, and
 * whatever order a new list gives. They also keep it for `absenceMs`, the
 * wait of Follow, after the list stops holding any tab of theirs, so a
 * reconnect, which leaves before it joins again, and a first list that misses
 * them do not move them. A person whom the list holds again after that wait,
 * and a person whom it holds for the first time, arrive at the end.
 */
export function arrivals(
  order: readonly Arrival[],
  users: readonly string[],
  now: number,
): Arrival[] {
  const present = new Set(users);
  const next: Arrival[] = [];
  const placed = new Set<string>();
  for (const { user, away } of order) {
    if (away !== undefined && now - away >= absenceMs) continue;
    if (present.has(user)) {
      next.push({ user });
      placed.add(user);
    } else next.push({ user, away: away ?? now });
  }
  for (const user of present) if (!placed.has(user)) next.push({ user });
  return next;
}

/** The people of the list in the bar's order. */
export function inOrder<T extends { id: string }>(
  people: readonly T[],
  order: readonly Arrival[],
): T[] {
  const byUser = new Map(people.map((person) => [person.id, person]));
  return order.flatMap(({ user }) => byUser.get(user) ?? []);
}
