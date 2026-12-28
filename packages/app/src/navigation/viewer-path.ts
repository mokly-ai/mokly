import { isScreenPath } from "../viewer/screen-path";

import { keepQueryKeys, removeQueryKeys } from "./query";

/**
 * The branch and the screen in the path of a viewer address, as
 * `docs/protocol/cloud/viewer-paths.md` gives them. The rest of the
 * application reads and writes one address through these functions, so only
 * this module knows which of its two forms an address has.
 */

/**
 * The part that ends the page's own path and starts the screen's. Git allows
 * it in no branch name.
 */
const screenMarker = "~";

/** The marker of earlier links, which only a branch name can hold too. */
const earlierMarker = "screens";

const branchKeys = new Set(["branch"]);
const screenKeys = new Set(["catalogueScreen"]);

/**
 * Whether a path names the branch. Git refuses every other name, for a part or
 * for a character, but an upload can still give one to a publication.
 */
function pathHoldsBranch(branch: string): boolean {
  return (
    !/[ ~^:?*[\\]/.test(branch) &&
    branch.split("/").every((part) => !["", ".", ".."].includes(part))
  );
}

/** `encodeURIComponent`, and also the characters that it leaves for a query. */
function encoded(text: string): string {
  return encodeURIComponent(text).replace(
    /[!'()*]/g,
    (character) => "%" + character.charCodeAt(0).toString(16).toUpperCase(),
  );
}

/** A branch name with its escapes, and with its slashes as they are. */
function escapedName(name: string): string {
  return name.replace(/[^\w.@+=,\-/]+/g, encoded);
}

/** The end of a branch's address: its path, or its query where none holds it. */
export function branchTail(branch: string): string {
  return pathHoldsBranch(branch)
    ? "/branches/" + escapedName(branch)
    : "/branches?" + new URLSearchParams({ branch }).toString();
}

/** The parts of a path, each with its escapes and with the marker as it is. */
export function escapedParts(parts: readonly string[]): string {
  return parts
    .map((part) => (part === screenMarker ? part : escapedName(part)))
    .join("/");
}

/** Where the screen's marker stands in the decoded parts after `/branches/`. */
function markerIn(parts: readonly string[]): number {
  return parts.indexOf(screenMarker);
}

/** The branch that the decoded parts after `/branches/` name, without a screen. */
export function routedBranch(parts: readonly string[]): string | undefined {
  const marker = markerIn(parts);
  return (
    (marker === -1 ? parts : parts.slice(0, marker)).join("/") || undefined
  );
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
  const own = [project, "branches", ...parts].join("/");
  const named = parts.length > 0;
  const branch = named ? decoded(parts.join("/")) : only(query, "branch");
  if (branch === undefined || !pathHoldsBranch(branch))
    return { path: own, holdsScreen: named, rest: query, moved: false };
  const path = project + branchTail(branch);
  const rest = removeQueryKeys(query, branchKeys);
  return {
    path,
    holdsScreen: true,
    rest,
    moved: path !== own || rest !== query,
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
  const own =
    kind === "branches"
      ? 1
      : kind === "pull-requests" || kind === "threads"
        ? 2
        : 0;
  if (own === 2 && rest.length < 2) return plain;
  const after = rest.slice(own);
  const marker =
    own === 1
      ? markerIn(after.map((part) => decoded(part) ?? part))
      : [screenMarker, earlierMarker].includes(decoded(after[0] ?? "") ?? "")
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
    moved: moved || inQuery || named === "" || after[marker] !== screenMarker,
  };
}

/**
 * An address with each escaped marker in its path as it is. The router matches
 * the marker only so.
 */
export function literalMarkers(href: string): string {
  const [path] = href.split("?", 1);
  return (
    path.replace(/\/%7e(?=\/|$)/gi, "/" + screenMarker) +
    href.slice(path.length)
  );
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
