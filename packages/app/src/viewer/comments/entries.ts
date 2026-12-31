import type { CatalogueReadModel } from "@mokly/viewer";

import { entryHolds } from "../../data/comment-thread-entry";
import type { CommentThreadEntry } from "../../data/comment-thread-entry";
import type { CommentThreadAnchor } from "../../data/comments";
import type { ViewerSelection } from "../host";

/** What the comments read of one catalogue entry. */
export interface CommentEntry {
  title: string;
  /** Whether the viewer gives a pick of a part on it. */
  pickable: boolean;
  /** The views that the entry has, or none for an entry without views. */
  views: readonly Pick<CommentThreadAnchor, "viewport" | "colorScheme">[];
  threads: CommentThreadEntry;
}

/** The shown catalogue's entries, by their path. */
export type CommentEntries = ReadonlyMap<string, CommentEntry>;

export type CommentEntriesRead =
  | { status: "pending" | "failed" }
  | { status: "ready"; entries: CommentEntries };

export const noCommentEntries: CommentEntries = new Map();

/**
 * Each current entry of the catalogue, with the threads that belong to it: a
 * component's set is one entry under each of its paths, because the stage
 * shows the whole set, and a use case holds the threads on its steps.
 */
export function commentEntries(index: CatalogueReadModel): CommentEntries {
  const entries = new Map<string, CommentEntry>();
  const steps = new Map<string, Set<number>>();
  for (const { steps: shown } of index.useCases)
    shown.forEach(({ screenPath }, step) => {
      const known = steps.get(screenPath) ?? new Set();
      steps.set(screenPath, known.add(step));
    });
  const only = (path: string): CommentThreadEntry => ({
    paths: [path],
    steps: [],
    elsewhere: [...(steps.get(path) ?? [])].sort((a, b) => a - b),
  });
  const sets = new Map<string, string[]>();
  for (const { path, variantOf } of index.components) {
    const owner = variantOf ?? path;
    sets.set(owner, [...(sets.get(owner) ?? []), path]);
  }
  for (const { path, title, views } of index.screens)
    entries.set(path, { title, pickable: true, views, threads: only(path) });
  for (const { path, title, views, variantOf } of index.components) {
    const paths = (sets.get(variantOf ?? path) ?? [path]).sort();
    const threads = { paths, steps: [], elsewhere: [] };
    entries.set(path, { title, pickable: true, views, threads });
  }
  for (const { path, title, steps: shown } of index.useCases) {
    const screens = shown.map(({ screenPath }) => screenPath);
    const threads = { paths: [path], steps: screens, elsewhere: [] };
    entries.set(path, { title, pickable: true, views: [], threads });
  }
  for (const { path, title } of [...index.pages, ...index.documents])
    entries.set(path, {
      title,
      pickable: false,
      views: [],
      threads: only(path),
    });
  return entries;
}

/**
 * The path of the entry that shows a thread: the shown one when the thread
 * belongs to it, else the screen, or for a step, the first use case that has
 * the step.
 */
export function threadHome(
  entries: CommentEntries,
  anchor: CommentThreadAnchor,
  shown: string | undefined,
): string {
  const holds = (path: string) => {
    const entry = entries.get(path);
    return entry !== undefined && entryHolds(entry.threads, anchor);
  };
  if (shown !== undefined && holds(shown)) return shown;
  if (anchor.stepIndex === undefined || holds(anchor.screenPath))
    return anchor.screenPath;
  return [...entries.keys()].find(holds) ?? anchor.screenPath;
}

/** One viewport and one scheme. */
type CommentView = Pick<CommentThreadAnchor, "viewport" | "colorScheme">;

/**
 * Whether the viewer draws its compact layout, which shows one frame at a time:
 * the query of the canvas frames contract, asked at the moment of a post.
 */
function compactViewer(): boolean {
  return globalThis.matchMedia?.("(width < 56.25rem)").matches === true;
}

/**
 * The view that a comment on the whole shown entry is about: the view of the
 * stage in the compact layout, which shows one, and on a use case, whose own
 * filter the selection does not name, so the frame nearest the stage's centre
 * gives it. Elsewhere it is the selected view, and Desktop for Both.
 */
export function shownView(
  selection: Pick<ViewerSelection, "viewport" | "scheme">,
  stage: CommentView | undefined,
  entry: CommentEntry | undefined,
  compact: boolean = compactViewer(),
): CommentView {
  const staged = compact || (entry?.threads.steps.length ?? 0) > 0;
  if (staged && stage !== undefined) return stage;
  const both = compact ? "mobile" : "desktop";
  return {
    viewport: selection.viewport === "both" ? both : selection.viewport,
    colorScheme: selection.scheme,
  };
}

/**
 * The anchor of a new thread on the whole shown entry, on a view that the
 * entry has: the wanted one, or the nearest, because the stage falls back
 * the same way, such as to Light on a screen without a dark view.
 */
export function screenAnchor(
  commit: string,
  screenPath: string,
  wanted: CommentView,
  views: CommentEntry["views"],
): CommentThreadAnchor {
  const rank = (view: CommentView) =>
    2 * Number(view.viewport === wanted.viewport) +
    Number(view.colorScheme === wanted.colorScheme);
  const [nearest = wanted] = [...views].sort((a, b) => rank(b) - rank(a));
  return {
    commit,
    screenPath,
    viewport: nearest.viewport,
    colorScheme: nearest.colorScheme,
    part: { kind: "screen" },
  };
}
