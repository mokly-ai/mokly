import { viewerPage } from "./viewer-path";

/**
 * Which navigation brought the reader to a history entry.
 *
 * Two navigations can open the same address, such as a press of the reader and
 * a page that presence opens, and the router writes the entry of a page later
 * than the press that opens it. So each entry keeps an ID in its state, and
 * the code that opens an address can claim it first with an ID of its own.
 * `address.ts` writes the entries.
 */
const stateKey = "moklyNavigation";

/** Differs in each document, because an entry outlasts a reload. */
const documentId = Math.random().toString(36).slice(2);
let made = 0;

export function newNavigation(): string {
  made += 1;
  return `${documentId}-${made}`;
}

/**
 * The navigation that a history entry's state names. Only the router writes a
 * state that names none.
 */
export function navigationOf(state: unknown): string | undefined {
  if (typeof state !== "object" || state === null || !(stateKey in state))
    return undefined;
  const navigation = state[stateKey];
  return typeof navigation === "string" ? navigation : undefined;
}

/** A history entry's state with a navigation, or as it is without one. */
export function withNavigation(
  state: unknown,
  navigation: string | undefined,
): unknown {
  if (navigation === undefined) return state;
  return typeof state === "object" || state === undefined
    ? { ...state, [stateKey]: navigation }
    : state;
}

/** The navigation that brought the reader to the entry they are on. */
export function currentNavigation(): string | undefined {
  return typeof window === "undefined"
    ? undefined
    : navigationOf(window.history?.state);
}

let claims: { destination: string; navigation: string }[] = [];

/** An address by what it names, however its writer escapes and orders it. */
function destination(href: string | URL): string | undefined {
  try {
    const { origin, pathname, search } = new URL(href, window.location.href);
    const { path, query } = viewerPage(pathname, search);
    const keys = [...new URLSearchParams(query)].map((pair) => pair.join("="));
    return JSON.stringify([origin, decodeURIComponent(path), keys.sort()]);
  } catch {
    return undefined;
  }
}

/** The entry that next opens `href` belongs to `navigation`. */
export function claimNavigation(href: string, navigation: string): void {
  const named = destination(href);
  if (named !== undefined) claims.push({ destination: named, navigation });
}

/**
 * Take the newest claim of the address that an entry opens. The router can
 * write one entry for several quick navigations, so the claims made before it
 * go too.
 */
function takeNavigation(
  href: string | URL | null | undefined,
): string | undefined {
  if (href === null || href === undefined || claims.length === 0)
    return undefined;
  const named = destination(href);
  const index = claims.findLastIndex((claim) => claim.destination === named);
  if (index === -1) return undefined;
  const { navigation } = claims[index];
  claims = claims.slice(index + 1);
  return navigation;
}

/**
 * The state of a new entry: the navigation that its writer names, else the one
 * that claimed its address, else a new one.
 */
export function pushedState(
  state: unknown,
  href: string | URL | null | undefined,
): unknown {
  const navigation =
    navigationOf(state) ?? takeNavigation(href) ?? newNavigation();
  return withNavigation(state, navigation);
}

/**
 * The state of a replaced entry, which keeps its navigation: a redirect or a
 * correction is part of the navigation that it completes.
 */
export function replacedState(state: unknown): unknown {
  const navigation =
    navigationOf(state) ?? currentNavigation() ?? newNavigation();
  return withNavigation(state, navigation);
}
