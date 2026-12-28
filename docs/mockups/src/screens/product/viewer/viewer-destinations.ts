import { bannerOrigin } from "../../../fixtures/comments";
import type { DrawnProject } from "../../../fixtures/commit-history";
import {
  currentCommit,
  failedCommit,
  historyBranch,
} from "../../../fixtures/commit-history";

/**
 * Where a link to the viewer of one commit leads. The link names the
 * project, the reference and the commit that it opens, and the screen and
 * the view where it opens one, and leads to the drawing that shows exactly
 * that viewer. A viewer that no drawing shows has no destination, so its
 * link is no link, and no History row, no Close and no View original opens a
 * drawing of another project, reference or commit.
 */
export interface ViewerPlace {
  project: DrawnProject;
  reference: string;
  commit: string;
  /** The screen that the address names, where it names one. */
  screen?: string;
  /** The view of that screen, such as `desktop-light`, where it names one. */
  view?: string;
}

/** The drawings of a viewer at one commit, each with what it shows. */
const drawings: readonly { place: ViewerPlace; path: string }[] = [
  // The commit on the stage of History's branch, at its alias or its own
  // address, while History's newest commit gets ready by its build.
  {
    place: { ...historyBranch, commit: currentCommit.sha },
    path: "app/viewer/branch/latest/waiting",
  },
  // The commit whose build failed has no stored render, so its view sandbox
  // shows its live screens.
  {
    place: { ...historyBranch, commit: failedCommit.sha },
    path: "app/viewer/branch/live/commit",
  },
  // The commit where the banner's thread started, on the thread's screen
  // and view, as View original opens it.
  {
    place: { project: historyBranch.project, ...bannerOrigin },
    path: "app/viewer/branch/latest/older",
  },
];

/** The drawing of one viewer, or none where no drawing shows it. */
export function viewerDestination(place: ViewerPlace): string | undefined {
  return drawings.find(
    ({ place: drawn }) =>
      drawn.project === place.project &&
      drawn.reference === place.reference &&
      drawn.commit === place.commit &&
      drawn.screen === place.screen &&
      drawn.view === place.view,
  )?.path;
}
