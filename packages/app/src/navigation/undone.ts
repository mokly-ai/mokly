import { navigationOf } from "./navigation-id";

/**
 * What waits for an undone entry to give way to another page.
 *
 * `history.back()` lands in a later task. The router then shows the page of
 * the entry, and after that it writes the entry's address once more. A write
 * of the application before that one would be lost, so what the undo makes
 * way for waits for the router's own write. A new entry, or another traversal
 * before that write, means that the reader went elsewhere first, so it ends
 * the wait. `address.ts` reports each step.
 */
let waiting: { run: () => void; landed: boolean } | undefined;

export const undone = {
  /** Wait for the next undo to land, in place of any earlier wait. */
  wait(run: (() => void) | undefined): void {
    waiting = run && { run, landed: false };
  },
  /** A traversal that the router acts on landed: the undo, or a later one. */
  landed(): void {
    waiting = waiting?.landed
      ? undefined
      : waiting && { ...waiting, landed: true };
  },
  /** An entry was replaced with `state`, by the router or the application. */
  written(state: unknown): void {
    if (!waiting?.landed || navigationOf(state) !== undefined) return;
    const { run } = waiting;
    waiting = undefined;
    run();
  },
  /** An entry was pushed. */
  drop(): void {
    waiting = undefined;
  },
};
