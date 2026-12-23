import { isScreenPath } from "../viewer/screen-path";

import { keepQueryKeys, removeQueryKeys } from "./query";

/**
 * The branch and the screen in the path of a viewer address, as
 * `docs/protocol/cloud/viewer-paths.md` gives them. The rest of the
 * application reads and writes one address through these functions, so only
 * this module knows which of its two forms an address has.
 */

/** The part that ends the page's own path and starts the screen's. */
const screenMarker = "screens";

const branchKeys = new Set(["branch"]);
const screenKeys = new Set(["catalogueScreen"]);

/** One part of a branch name that a path holds as it is or percent-encoded. */
const heldPart = /^[A-Za-z0-9._@+=,\-\u00a0-\ud7ff\ue000-\u{10ffff}]+$/u;

/** Whether a path can name the branch, so that every reader gets it back. */
export function pathHoldsBranch(branch: string): boolean {
  return branch
    .split("/")
    .every(
      (part, index) =>
        heldPart.test(part) &&
        part !== "." &&
        part !== ".." &&
        (index === 0 || part !== screenMarker),
    );
}

/** The end of a branch's address: its path, or its query where none holds it. */
export function branchTail(branch: string): string {
  return pathHoldsBranch(branch)
    ? "/branches/" + branch.replace(/[^\u0020-\u007e]+/g, encodeURIComponent)
    : "/branches?" + new URLSearchParams({ branch }).toString();
}

/** Where the screen's marker stands in the decoded parts after `/branches/`. */
function markerIn(parts: readonly string[]): number {
  return parts.indexOf(screenMarker, 1);
}

/** The branch that the decoded parts after `/branches/` name, without a screen. */
export function routedBranch(parts: readonly string[]): string {
  const marker = markerIn(parts);
  return (marker === -1 ? parts : parts.slice(0, marker)).join("/");
}

/** One viewer address in the parts that the application works with. */
export interface ViewerPage {
  /** The path of the page alone, without a screen. */
  path: string;
  /** Whether the path can end in a screen. */
  holdsScreen: boolean;
  /**
   * The address's query, with the screen that its path names under
   * `catalogueScreen`, and without a branch that its path names.
   */
  query: string;
  /** Whether another form of the same address is the one to show. */
  moved: boolean;
}

function decoded(value: string): string | undefined {
  try {
    return decodeURIComponent(value);
  } catch {
    return undefined;
  }
}

function joined(...parts: string[]): string {
  return parts.filter(Boolean).join("&");
}

/** The one value a query gives the key, or nothing when absent or repeated. */
function only(query: string, key: string): string | undefined {
  const values = new URLSearchParams(query).getAll(key);
  return values.length === 1 && values[0].length > 0 ? values[0] : undefined;
}

/** The page of a branch address in the form that holds the branch. */
function branchPage(
  project: string,
  parts: readonly string[],
  query: string,
): Omit<ViewerPage, "query"> & { rest: string } {
  const own = `${project}/branches`;
  const named = parts.length > 0;
  const branch = named ? decoded(parts.join("/")) : only(query, "branch");
  const rest = named ? removeQueryKeys(query, branchKeys) : query;
  if (branch !== undefined && !pathHoldsBranch(branch)) {
    const kept = named
      ? joined(new URLSearchParams({ branch }).toString(), rest)
      : rest;
    return { path: own, holdsScreen: false, rest: kept, moved: named };
  }
  if (named)
    return {
      path: [own, ...parts].join("/"),
      holdsScreen: true,
      rest,
      moved: rest !== query,
    };
  if (branch === undefined)
    return { path: own, holdsScreen: false, rest, moved: false };
  return {
    path: project + branchTail(branch),
    holdsScreen: true,
    rest: removeQueryKeys(query, branchKeys),
    moved: true,
  };
}

/** Read one address, whichever form its branch and its screen have. */
export function viewerPage(pathname: string, search = ""): ViewerPage {
  const query = search.startsWith("?") ? search.slice(1) : search;
  const parts = pathname.replace(/\/+$/, "").split("/");
  const project = parts.slice(0, 3).join("/");
  const rest = parts.slice(3);
  const [kind] = rest;
  const plain = { path: pathname, holdsScreen: false, query, moved: false };
  if (parts.length < 3) return plain;
  const own = kind === "branches" ? 1 : kind === "pull-requests" ? 2 : 0;
  if (own === 2 && rest.length < 2) return plain;
  const after = rest.slice(own);
  const marker =
    own === 1
      ? markerIn(after.map((part) => decoded(part) ?? part))
      : after[0] === screenMarker
        ? 0
        : -1;
  if (own !== 1 && marker === -1 && after.length > 0) return plain;
  const named = marker === -1 ? undefined : after.slice(marker + 1).join("/");
  const page =
    own === 1
      ? branchPage(
          project,
          marker === -1 ? after : after.slice(0, marker),
          query,
        )
      : {
          path:
            marker === -1
              ? pathname
              : [project, ...rest.slice(0, own)].join("/"),
          holdsScreen: true,
          rest: query,
          moved: false,
        };
  const { path, holdsScreen, moved } = page;
  const inQuery = keepQueryKeys(page.rest, screenKeys) !== "";
  if (named === undefined)
    return {
      path,
      holdsScreen,
      query: page.rest,
      moved: moved || (holdsScreen && inQuery),
    };
  const screen = named && new URLSearchParams({ catalogueScreen: named });
  return {
    path,
    holdsScreen,
    query: joined(
      removeQueryKeys(page.rest, screenKeys),
      screen && screen.toString(),
    ),
    moved: moved || inQuery || named === "",
  };
}

/** The path of the page that an address is on, without its screen. */
export function pagePath(pathname: string): string {
  return viewerPage(pathname).path;
}

/** The path of one screen on a page whose path can end in one. */
export function screenPath(page: string, screen: string | undefined): string {
  return screen === undefined
    ? page
    : `${page.replace(/\/+$/, "")}/${screenMarker}/${screen}`;
}

/**
 * An address in the form to show, with every other query byte as it was. A
 * screen that no path can hold stays in the query, where reading corrects it.
 */
export function viewerPageHref(href: string): string {
  const split = href.indexOf("?");
  const page =
    split === -1
      ? viewerPage(href)
      : viewerPage(href.slice(0, split), href.slice(split));
  const screen = only(page.query, "catalogueScreen");
  const held =
    page.holdsScreen && screen !== undefined && isScreenPath(screen)
      ? screen
      : undefined;
  const query =
    held === undefined ? page.query : removeQueryKeys(page.query, screenKeys);
  const path = screenPath(page.path, held);
  return query === "" ? path : `${path}?${query}`;
}
