import type { Viewport } from "@mokly/mokly";

import type { CloudState } from "../../../fixtures/cloud-machine";
import { newestCommit } from "../../../fixtures/commit-history";

import type { LatestCommit } from "./latest-offer";
import { StandalonePage } from "./standalone-page";

const screen = "app/viewer/branch/latest";

/**
 * The branch while its newest commit has no stored render: the stage shows
 * the newest stored render at once, and the chrome names the newest commit
 * beside the pill on the full bar, or in a note above the dock on the
 * compact bar. The reader stays where they are until they press View
 * latest. The bar draws the cloud only while a machine starts or runs for
 * that commit, never while only its build runs.
 */
function LatestPage({
  viewport,
  state,
  variant,
  cloud,
}: {
  viewport: Viewport;
  state: LatestCommit["state"];
  variant?: string;
  cloud?: CloudState;
}) {
  return (
    <StandalonePage
      viewport={viewport}
      state="default"
      screen={variant === undefined ? screen : screen + "/" + variant}
      latest={{ sha: newestCommit.sha, state }}
      {...(cloud === undefined ? {} : { cloud })}
    />
  );
}

/** The newest commit is ready, so the chrome offers View latest. */
export function ViewerLatestScreen({ viewport }: { viewport: Viewport }) {
  return <LatestPage viewport={viewport} state="ready" />;
}

/** The newest commit's build runs, so it gets ready with no machine. */
export function ViewerLatestWaitingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <LatestPage viewport={viewport} state="waiting" variant="waiting" />;
}

/**
 * No build of the newest commit runs, so a machine starts its live screens,
 * and the full bar's cloud shimmers while it starts.
 */
export function ViewerLatestStartingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <LatestPage
      viewport={viewport}
      state="waiting"
      variant="starting"
      cloud="starting"
    />
  );
}

/**
 * The newest commit could not get ready: its build or its live start
 * failed. A machine that failed to start has no cloud. View latest still
 * opens the commit, whose stage says what failed and offers its own retry.
 */
export function ViewerLatestFailedScreen({ viewport }: { viewport: Viewport }) {
  return <LatestPage viewport={viewport} state="failed" variant="failed" />;
}
