import type {
  FrameRef,
  StagePointer,
  StageSelection,
  StageView,
} from "@mokly/viewer";

import type {
  PresenceCursor,
  PresenceFrame,
  PresenceLocation,
  PresenceSelection,
  PresenceView,
  Publication,
  PullRequest,
} from "../api/types";
import type { PublicationRef } from "../data/publications";
import type { ViewerSelection } from "../viewer/host";
import { compactName, uploadedFor } from "../viewer/resolution";

import { frameRef } from "./people";

/** The bounds of the presence fields, as the live presence contract sets them. */
const limits = {
  path: 256,
  branchBytes: 255,
  step: 1_000_000,
  coordinate: 1_000_000,
  zoom: { least: 0.08, most: 4 },
};

/** What the reader's page shows: a publication and the selection on it. */
export interface ReaderPage {
  publication: string;
  /** The branch that the bar shows, or null when the publication has none. */
  branch: string | null;
  /** The pull request that the bar shows, or null when it shows the branch. */
  pullRequest: number | null;
  selection: Pick<ViewerSelection, "screen" | "viewport" | "scheme">;
}

/**
 * The branch and the pull request that the bar shows: the publication's own,
 * or the address's reference when another reference uploaded the publication
 * for the same commit. `addressed` is the pull request that the address names.
 */
export function shownReference(
  publication: Publication,
  ref: PublicationRef | undefined,
  addressed: PullRequest | undefined,
): Pick<ReaderPage, "branch" | "pullRequest"> {
  if (ref === undefined || uploadedFor(publication, ref)) {
    const pull = publication.pullRequest ?? addressed;
    return { branch: publication.branch, pullRequest: pull?.number ?? null };
  }
  return ref.kind === "branch"
    ? { branch: ref.name, pullRequest: null }
    : {
        branch: addressed?.branch ?? publication.branch,
        pullRequest: ref.number,
      };
}

/** A branch of 1 to 255 UTF-8 bytes with no control character. */
function sendableBranch(branch: string): boolean {
  const bytes = new TextEncoder().encode(branch).length;
  return bytes > 0 && bytes <= limits.branchBytes && !/\p{Cc}/u.test(branch);
}

/**
 * The reader's place as `location` sends it, or null while the page shows no
 * publication. A path longer than the limit goes as catalogue home, and a
 * branch that the contract cannot carry sends no place at all.
 */
export function readerLocation(
  page: ReaderPage | null,
): PresenceLocation | null {
  if (page === null || page.branch === null || !sendableBranch(page.branch))
    return null;
  const { screen, viewport, scheme } = page.selection;
  return {
    publication: page.publication,
    branch: page.branch,
    pullRequest: page.pullRequest,
    screenPath:
      screen !== undefined && screen.length <= limits.path ? screen : null,
    viewport,
    colorScheme: scheme,
  };
}

function coordinate(value: number): boolean {
  return Number.isFinite(value) && Math.abs(value) <= limits.coordinate;
}

/** A frame of the reader's publication, or undefined past the contract's bounds. */
function anchor(
  frame: FrameRef,
  publication: string,
): PresenceFrame | undefined {
  const step = frame.stepIndex;
  if (frame.screenPath.length > limits.path) return undefined;
  if (step !== undefined && !(Number.isSafeInteger(step) && step >= 0))
    return undefined;
  if (step !== undefined && step > limits.step) return undefined;
  return {
    publication,
    screenPath: frame.screenPath,
    colorScheme: frame.colorScheme,
    ...(frame.viewport === undefined ? {} : { viewport: frame.viewport }),
    ...(step === undefined ? {} : { stepIndex: step }),
  };
}

/** The reader's pointer as `cursor` sends it; null when it cannot go. */
export function presenceCursor(
  pointer: StagePointer | null,
  publication: string,
): PresenceCursor | null {
  if (pointer === null) return null;
  const frame = anchor(pointer.frame, publication);
  const { x, y, dx, dy } = pointer;
  if (!frame || ![x, y, dx, dy].every(coordinate)) return null;
  return { frame, x, y, dx, dy };
}

/** The reader's stage view as `view` sends it; null when it cannot go. */
export function presenceView(
  view: StageView | null,
  publication: string,
): PresenceView | null {
  if (view === null) return null;
  const frame = anchor(view.frame, publication);
  const { zoom, x, y } = view;
  if (!frame || !coordinate(x) || !coordinate(y)) return null;
  if (!(zoom >= limits.zoom.least && zoom <= limits.zoom.most)) return null;
  return { zoom, frame, x, y };
}

/** The reader's canvas selection as `selection` sends it. */
export function presenceSelection(
  selection: StageSelection | null,
  publication: string,
): PresenceSelection | null {
  if (selection === null) return null;
  const frame = anchor(selection.frame, publication);
  if (!frame) return null;
  if (selection.key === undefined) return { frame };
  return /^[0-9a-f]{64}$/.test(selection.key)
    ? { frame, key: selection.key }
    : null;
}

/** A person's view as the reader's stage takes it. */
export function stageView(view: PresenceView): StageView {
  return { zoom: view.zoom, frame: frameRef(view.frame), x: view.x, y: view.y };
}

/** Whether two places name the same publication and the same screen. */
export function sameSpot(left: PresenceLocation, right: PresenceLocation) {
  return (
    left.publication === right.publication &&
    left.screenPath === right.screenPath
  );
}

/** Whether two places agree in every part that Go to opens. */
export function samePlace(left: PresenceLocation, right: PresenceLocation) {
  return (
    sameSpot(left, right) &&
    left.viewport === right.viewport &&
    left.colorScheme === right.colorScheme
  );
}

/** Whether two places send the same `location`. */
export function sameLocation(
  left: PresenceLocation | null,
  right: PresenceLocation | null,
): boolean {
  if (left === null || right === null) return left === right;
  return (
    samePlace(left, right) &&
    left.branch === right.branch &&
    left.pullRequest === right.pullRequest
  );
}

/** Whether a place names the same branch or pull request as the reader's. */
function sameReference(
  place: PresenceLocation,
  reader: PresenceLocation | null,
) {
  if (reader === null) return false;
  return place.pullRequest === null
    ? reader.pullRequest === null && reader.branch === place.branch
    : reader.pullRequest === place.pullRequest;
}

/**
 * Where a person reads, as the bar words it: the screen, by the title that
 * the reader's catalogue gives it, else by its path, and Catalogue for the
 * catalogue home; then, when it is not the reader's, the person's reference
 * by the compact bar's name, such as `Home · #1`.
 */
export function placeLabel(
  place: PresenceLocation,
  reader: PresenceLocation | null,
  titles: ReadonlyMap<string, string>,
): string {
  const screen =
    place.screenPath === null
      ? "Catalogue"
      : (titles.get(place.screenPath) ?? place.screenPath);
  if (sameReference(place, reader)) return screen;
  const reference =
    place.pullRequest === null ? place.branch : "#" + place.pullRequest;
  return screen + " · " + compactName(reference);
}
