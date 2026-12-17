import type {
  LocalRepositories,
  LocalRepository,
} from "../../../desktop/src/local-bridge";

/** What the session read says, as the start reads it. */
export type StartSession = "loading" | "signed-in" | "signed-out" | "error";

/**
 * Where the desktop app's start goes: a checkout, the first run, the
 * browser's own resolution (with Projects open while the app has no
 * repository), or a wait for the session.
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

/** The main worktree of the first repository, which the start falls back to. */
function firstCheckout(snapshot: LocalRepositories): string | undefined {
  return snapshot.repositories[0]?.checkouts[0]?.id;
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
 * when the read fails, it opens the first repository's main worktree, or the
 * first run with no repository. Signed in, it resolves as in a browser, with
 * Projects open while the app has no repository.
 */
export function dashboardStart(
  snapshot: LocalRepositories,
  last: string | undefined,
  session: StartSession,
): StartDecision {
  const shown = lastShown(snapshot, last);
  if (shown !== undefined) return { kind: "checkout", checkoutId: shown };
  if (session === "loading") return { kind: "wait" };
  if (session === "signed-in")
    return { kind: "cloud", projects: snapshot.repositories.length === 0 };
  const first = firstCheckout(snapshot);
  return first === undefined
    ? { kind: "first-run" }
    : { kind: "checkout", checkoutId: first };
}

/**
 * `/local` in the desktop app, with no add in progress. With a repository it
 * opens the checkout that the window showed last, else the first
 * repository's main worktree, and does not wait for the session read. With
 * no repository, a signed-in app goes to `/dashboard`, and any other app
 * shows the first run once the session read has answered.
 */
export function localIndexStart(
  snapshot: LocalRepositories,
  last: string | undefined,
  session: StartSession,
): StartDecision {
  const checkoutId = lastShown(snapshot, last) ?? firstCheckout(snapshot);
  if (checkoutId !== undefined) return { kind: "checkout", checkoutId };
  if (session === "loading") return { kind: "wait" };
  if (session === "signed-in" && snapshot.repositories.length === 0)
    return { kind: "dashboard" };
  return { kind: "first-run" };
}
