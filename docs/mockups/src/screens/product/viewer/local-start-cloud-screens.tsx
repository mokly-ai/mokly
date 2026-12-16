import type { Viewport } from "@mokly/mokly";

import type { CloudOff } from "./local-start-picker";
import { StartPage } from "./local-start-screens";

// status: "ahead" (local mode, agent sessions)

/**
 * The start place picker open while Cloud is not available: its row is
 * disabled, and its one line says what makes Cloud available. The picker
 * stays on Local checkout. The sign-in and the matched project are drawn
 * beside the start place's own drawing, and the start rights and the branch
 * on GitHub below it, at `cloud`.
 */

/** The picker open with Cloud disabled for one reason. */
function CloudOffPage({
  viewport,
  name,
  reason,
}: {
  viewport: Viewport;
  /** The drawing's path below the start place's. */
  name: string;
  reason: CloudOff;
}) {
  return (
    <StartPage
      viewport={viewport}
      name={name}
      place="local"
      open
      cloud={reason}
    />
  );
}

/** Signed out: Cloud needs a sign-in. */
export function StartSignedOutScreen({ viewport }: { viewport: Viewport }) {
  return (
    <CloudOffPage
      viewport={viewport}
      name="cloud-signed-out"
      reason="signed-out"
    />
  );
}

/** Signed in, but the checkout matches no project. */
export function StartNoProjectScreen({ viewport }: { viewport: Viewport }) {
  return (
    <CloudOffPage
      viewport={viewport}
      name="cloud-no-project"
      reason="no-project"
    />
  );
}

/**
 * The reader is signed in to a matched project but lacks a start right:
 * here GitHub is not connected. The reader's role and the project's
 * repository each give the same disabled row with their own line.
 */
export function StartCloudRightsScreen({ viewport }: { viewport: Viewport }) {
  return <CloudOffPage viewport={viewport} name="cloud" reason="no-github" />;
}

/** The API cannot use the reader's GitHub token. */
export function StartGitHubAgainScreen({ viewport }: { viewport: Viewport }) {
  return (
    <CloudOffPage
      viewport={viewport}
      name="cloud/github-again"
      reason="github-again"
    />
  );
}

/** The project's plan allows no agent branch. */
export function StartNoPlanScreen({ viewport }: { viewport: Viewport }) {
  return (
    <CloudOffPage viewport={viewport} name="cloud/no-plan" reason="no-plan" />
  );
}

/** The checkout's branch is not on GitHub, so Cloud has nothing to start from. */
export function StartNotOnGitHubScreen({ viewport }: { viewport: Viewport }) {
  return (
    <CloudOffPage
      viewport={viewport}
      name="cloud/not-on-github"
      reason="not-on-github"
    />
  );
}
