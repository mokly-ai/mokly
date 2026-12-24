import { escapedParts } from "./viewer-path";

/** One catch-all route that shows: the decoded parts before and in its tail. */
interface RouterPath {
  before: readonly string[];
  written: string;
  exact: string;
}

const held = new Set<RouterPath>();

/**
 * Keep the escapes of a catch-all route's `parts` until the answer runs.
 * Expo Router 56 joins these parts as they are when it writes the address, so
 * the branch `fix#12` becomes `fix` and a fragment. Version 58 escapes them.
 */
export function holdRouterPath(
  before: readonly string[],
  parts: readonly string[],
): () => void {
  const path = { before, written: parts.join("/"), exact: escapedParts(parts) };
  held.add(path);
  return () => {
    held.delete(path);
  };
}

function names(raw: string, part: string | undefined): boolean {
  try {
    return decodeURIComponent(raw) === part;
  } catch {
    return false;
  }
}

/** The address to write for `url`, which the router can have written. */
export function exactRouterPath(
  url: string | URL | null | undefined,
): string | URL | null | undefined {
  if (typeof url !== "string") return url;
  for (const { before, written, exact } of held) {
    const own = url.split("/", before.length + 1);
    if (!own.every((raw, index) => names(raw, ["", ...before][index])))
      continue;
    const tail = own.join("/").length + 1;
    const rest = url.slice(tail);
    if (rest === written || rest.startsWith(written + "?"))
      return url.slice(0, tail) + exact + rest.slice(written.length);
  }
  return url;
}
