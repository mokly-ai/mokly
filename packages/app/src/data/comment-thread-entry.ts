import type { CommentThreadAnchor } from "./comments";

/**
 * Which anchors belong to one catalogue entry, whose threads the viewer lists
 * together. It holds plain values, so equal entries have equal JSON.
 */
export interface CommentThreadEntry {
  /** The entry's path, and the path of each other row of a component's set. */
  paths: readonly string[];
  /** A use case's screens, one for each step in step order. */
  steps: readonly string[];
  /** The steps of the use cases that show this screen, by their index. */
  elsewhere: readonly number[];
  /** Whether every thread of the publication belongs to it. */
  every?: true;
}

/** Every thread of a publication, for an address that names no entry. */
export const everyEntry: CommentThreadEntry = {
  paths: [],
  steps: [],
  elsewhere: [],
  every: true,
};

/** An entry that the catalogue does not describe: its path alone. */
export function pathEntry(path: string): CommentThreadEntry {
  return { paths: [path], steps: [], elsewhere: [] };
}

/**
 * Whether a thread belongs to the entry. A thread on a use case's step
 * belongs to the use cases that show its screen at that step, and to the
 * screen itself only when no use case does.
 */
export function entryHolds(
  entry: CommentThreadEntry,
  anchor: Pick<CommentThreadAnchor, "screenPath" | "stepIndex">,
): boolean {
  if (entry.every) return true;
  const { screenPath, stepIndex } = anchor;
  if (stepIndex === undefined) return entry.paths.includes(screenPath);
  if (entry.steps[stepIndex] === screenPath) return true;
  return (
    entry.paths.includes(screenPath) && !entry.elsewhere.includes(stepIndex)
  );
}

/**
 * The path that the list read can filter by, or nothing for an entry whose
 * threads have several paths, which reads every thread of the publication.
 */
export function listedPath(entry: CommentThreadEntry): string | undefined {
  return entry.paths.length === 1 && entry.steps.length === 0
    ? entry.paths[0]
    : undefined;
}
