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
} from "../api/types";
import type { ViewerSelection } from "../viewer/host";
import { compactName } from "../viewer/resolution";

/** The bounds of the presence fields, as the live presence contract sets them. */
const limits = {
  path: 256,
  branchBytes: 255,
  step: 1_000_000,
  coordinate: 1_000_000,
  zoom: { least: 0.08, most: 4 },
};

/** The branch and commit of the screens that a reader sees. */
type ShownScreens = Pick<PresenceLocation, "branch" | "commit">;

/** The reference that a reader's bar shows. */
type ShownReference = {
  branch: string | null;
  pullRequest: PresenceLocation["pullRequest"];
};

/**
 * Where the reader's page is, which Follow and Go to read: `ready` while its
 * stage shows the place, `pending` while it opens the place and its live
 * screens start, and `absent` while it shows no screens. Only a ready place
 * goes in `location`.
 */
export type ReaderPlace =
  { kind: "ready" | "pending"; place: PresenceLocation } | { kind: "absent" };

export const noPlace: ReaderPlace = { kind: "absent" };

/** The place that `location` sends; undefined while the page resolves. */
export function shownPlace(
  page: ReaderPlace | undefined,
): PresenceLocation | null | undefined {
  if (page === undefined) return undefined;
  return page.kind === "ready" ? page.place : null;
}

/** A branch of 1 to 255 UTF-8 bytes with no control character. */
function sendableBranch(branch: string): boolean {
  const bytes = new TextEncoder().encode(branch).length;
  return bytes > 0 && bytes <= limits.branchBytes && !/\p{Cc}/u.test(branch);
}

/**
 * The reader's place as `location` sends it. A path longer than the limit
 * goes as catalogue home. An absent or invalid branch gives no place.
 */
export function readerLocation(
  page:
    | (ShownReference & {
        commit: PresenceLocation["commit"];
        selection: Pick<ViewerSelection, "screen" | "viewport" | "scheme">;
      })
    | null,
): PresenceLocation | null {
  if (page === null || page.branch === null || !sendableBranch(page.branch))
    return null;
  const { screen, viewport, scheme } = page.selection;
  return {
    branch: page.branch,
    commit: page.commit,
    pullRequest: page.pullRequest,
    screenPath:
      screen !== undefined && screen.length <= limits.path ? screen : null,
    viewport,
    colorScheme: scheme,
  };
}

/** The reader's place of a page whose stage shows or opens the screens. */
export function readerPlace(
  kind: "ready" | "pending",
  page: Parameters<typeof readerLocation>[0],
): ReaderPlace {
  const place = readerLocation(page);
  return place === null ? noPlace : { kind, place };
}

function coordinate(value: number): boolean {
  return Number.isFinite(value) && Math.abs(value) <= limits.coordinate;
}

/** A frame of the reader's screens, or undefined past the contract's bounds. */
function anchor(
  frame: FrameRef,
  screens: ShownScreens,
): PresenceFrame | undefined {
  const step = frame.stepIndex;
  if (frame.screenPath.length > limits.path) return undefined;
  if (step !== undefined && !(Number.isSafeInteger(step) && step >= 0))
    return undefined;
  if (step !== undefined && step > limits.step) return undefined;
  return {
    branch: screens.branch,
    commit: screens.commit,
    screenPath: frame.screenPath,
    colorScheme: frame.colorScheme,
    ...(frame.viewport === undefined ? {} : { viewport: frame.viewport }),
    ...(step === undefined ? {} : { stepIndex: step }),
  };
}

/** The reader's pointer as `cursor` sends it; null when it cannot go. */
export function presenceCursor(
  pointer: StagePointer | null,
  screens: ShownScreens,
): PresenceCursor | null {
  if (pointer === null) return null;
  const frame = anchor(pointer.frame, screens);
  const { x, y, dx, dy } = pointer;
  if (!frame || ![x, y, dx, dy].every(coordinate)) return null;
  return { frame, x, y, dx, dy };
}

/** The reader's stage view as `view` sends it; null when it cannot go. */
export function presenceView(
  view: StageView | null,
  screens: ShownScreens,
): PresenceView | null {
  if (view === null) return null;
  const frame = anchor(view.frame, screens);
  const { zoom, x, y } = view;
  if (!frame || !coordinate(x) || !coordinate(y)) return null;
  if (!(zoom >= limits.zoom.least && zoom <= limits.zoom.most)) return null;
  return { zoom, frame, x, y };
}

/** The reader's canvas selection as `selection` sends it. */
export function presenceSelection(
  selection: StageSelection | null,
  screens: ShownScreens,
): PresenceSelection | null {
  if (selection === null) return null;
  const frame = anchor(selection.frame, screens);
  if (!frame) return null;
  if (selection.key === undefined) return { frame };
  return /^[0-9a-f]{64}$/.test(selection.key)
    ? { frame, key: selection.key }
    : null;
}

/** The frame as the viewer names it, without the branch and commit. */
export function frameRef(frame: PresenceFrame): FrameRef {
  return {
    screenPath: frame.screenPath,
    colorScheme: frame.colorScheme,
    ...(frame.viewport === undefined ? {} : { viewport: frame.viewport }),
    ...(frame.stepIndex === undefined ? {} : { stepIndex: frame.stepIndex }),
  };
}

/** A person's view as the reader's stage takes it. */
export function stageView(view: PresenceView): StageView {
  return { zoom: view.zoom, frame: frameRef(view.frame), x: view.x, y: view.y };
}

/** Whether two places or frame anchors show the same screens. */
export function sameScreens(left: ShownScreens, right: ShownScreens) {
  return (
    left.commit === right.commit &&
    (left.commit !== null || left.branch === right.branch)
  );
}

/** Whether two places agree in every part that Go to opens. */
export function samePlace(left: PresenceLocation, right: PresenceLocation) {
  return (
    sameScreens(left, right) &&
    sameReference(left, right) &&
    left.screenPath === right.screenPath &&
    left.viewport === right.viewport &&
    left.colorScheme === right.colorScheme
  );
}

/**
 * Whether a page opens a place without a change of its address: its stage
 * shows the same screens on the same branch or pull request.
 */
export function opensInPlace(
  page: ReaderPlace | undefined,
  place: PresenceLocation,
): boolean {
  const here = shownPlace(page);
  return !!here && sameScreens(here, place) && sameReference(here, place);
}

/** Whether two reports of a page name the same place, shown or still opening. */
export function sameTarget(left: ReaderPlace, right: ReaderPlace): boolean {
  if (left.kind === "absent" || right.kind === "absent") return false;
  return samePlace(left.place, right.place);
}

/** Whether two reports of a page show the same place, or open it. */
export function samePage(
  left: ReaderPlace | undefined,
  right: ReaderPlace | undefined,
): boolean {
  if (left === undefined || right === undefined) return false;
  return left.kind === right.kind && sameTarget(left, right);
}

/** Whether two places send the same `location`. */
export function sameLocation(
  left: PresenceLocation | null,
  right: PresenceLocation | null,
): boolean {
  if (left === null || right === null) return left === right;
  return samePlace(left, right) && left.branch === right.branch;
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
