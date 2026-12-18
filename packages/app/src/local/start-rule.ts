import type {
  LocalRepositories,
  LocalRepository,
} from "../../../desktop/src/local-bridge";

/** What the session read says, as the start reads it. */
export type StartSession = "loading" | "signed-in" | "signed-out" | "error";

/**
 * Where the desktop app's start goes: a checkout, the first run, the
 * browser's own resolution (with Projects open while the app has no checkout
 * to open), or a wait for the session.
 */
export type StartDecision =
  | { kind: "checkout"; checkoutId: string }
  | { kind: "first-run" }
  | { kind: "cloud"; projects: boolean }
  | { kind: "dashboard" }
  | { kind: "wait" };

/** Whether an added repository holds the checkout. */
export function holdsCheckout(
  snapshot: LocalRepositories,
  checkoutId: string,
): boolean {
  return snapshot.repositories.some((repository) =>
    repository.checkouts.some((checkout) => checkout.id === checkoutId),
  );
}

/**
 * The checkout that the start falls back to: the first checkout of the first
 * repository that lists one, which is its main worktree. A repository whose
 * folder Git cannot read lists none. With none, the app has nothing to open,
 * and it starts as with no repository.
 */
function startCheckout(snapshot: LocalRepositories): string | undefined {
  for (const repository of snapshot.repositories) {
    const first = repository.checkouts[0];
    if (first !== undefined) return first.id;
  }
  return undefined;
}

/**
 * The checkout that a repository opens: the last one of it that the window
 * showed, while the repository still holds it, else its main worktree. A
 * repository with no checkout opens nothing.
 */
export function repositoryCheckout(
  repository: LocalRepository,
  remembered: string | undefined,
): string | undefined {
  const held = repository.checkouts.some(({ id }) => id === remembered);
  return held ? remembered : repository.checkouts[0]?.id;
}

/** The checkout that the window showed last, while a repository holds it. */
function lastShown(
  snapshot: LocalRepositories,
  last: string | undefined,
): string | undefined {
  return last !== undefined && holdsCheckout(snapshot, last) ? last : undefined;
}

/**
 * `/dashboard` in the desktop app. The checkout that the window showed last
 * opens at once: the start does not wait for the session read, so the app
 * opens offline. Otherwise the start waits for the session: signed out, or
 * when the read fails, it opens the start's checkout, or the first run with
 * nothing to open. Signed in, it resolves as in a browser, with Projects open
 * while the app has nothing to open.
 */
export function dashboardStart(
  snapshot: LocalRepositories,
  last: string | undefined,
  session: StartSession,
): StartDecision {
  const shown = lastShown(snapshot, last);
  if (shown !== undefined) return { kind: "checkout", checkoutId: shown };
  if (session === "loading") return { kind: "wait" };
  const checkoutId = startCheckout(snapshot);
  if (session === "signed-in")
    return { kind: "cloud", projects: checkoutId === undefined };
  return checkoutId === undefined
    ? { kind: "first-run" }
    : { kind: "checkout", checkoutId };
}

/**
 * `/local` in the desktop app, with no add in progress. It opens the
 * checkout that the window showed last, else the start's checkout, and does
 * not wait for the session read. With nothing to open, a signed-in app goes
 * to `/dashboard`, and any other app shows the first run once the session
 * read has answered.
 */
export function localIndexStart(
  snapshot: LocalRepositories,
  last: string | undefined,
  session: StartSession,
): StartDecision {
  const checkoutId = lastShown(snapshot, last) ?? startCheckout(snapshot);
  if (checkoutId !== undefined) return { kind: "checkout", checkoutId };
  if (session === "loading") return { kind: "wait" };
  if (session === "signed-in") return { kind: "dashboard" };
  return { kind: "first-run" };
}
