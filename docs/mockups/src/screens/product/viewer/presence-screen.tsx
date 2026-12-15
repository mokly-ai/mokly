import type { Viewport } from "@mokly/mokly";

import { manyPeople, menuPerson, twoPeople } from "../../../fixtures/presence";
import { pullRequest } from "../../../fixtures/publications";

import { followingPath, manyPath, presencePath } from "./presence-destinations";
import { compactLabel } from "./published-bar";
import { PullRequestPage } from "./pull-request-page";
import { StandalonePage } from "./standalone-page";

/**
 * Two people: Cal reads the branch, and Maya Chen has the same screen open.
 * The bar draws her avatar before History.
 */
export function ViewerPresenceScreen({ viewport }: { viewport: Viewport }) {
  return (
    <StandalonePage
      viewport={viewport}
      state="default"
      screen={presencePath}
      presence={{ people: twoPeople }}
    />
  );
}

/**
 * Many people: seven others. The full bar draws three avatars and the count
 * of the rest, and the compact bar one control with the first avatar and the
 * count of the rest.
 */
export function ViewerPresenceManyScreen({ viewport }: { viewport: Viewport }) {
  return (
    <StandalonePage
      viewport={viewport}
      state="default"
      screen={manyPath}
      presence={{ people: manyPeople }}
    />
  );
}

/**
 * Following Alex, who reads the pull request: the reader's view moved with
 * Alex's onto it, so the chrome names the pull request. The bar says whom
 * the reader follows, with Stop, and Alex's avatar carries a ring in Alex's
 * colour.
 */
export function ViewerPresenceFollowingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <PullRequestPage
      viewport={viewport}
      state="default"
      screen={followingPath}
      presence={{
        people: manyPeople,
        reader: compactLabel(pullRequest.number + " " + pullRequest.title),
        following: menuPerson,
      }}
    />
  );
}

/**
 * The live channel reconnects: the bar keeps the people it last knew, faded
 * and disabled, after the retry glyph, which Reconnecting titles. Cursors
 * and selections hide meanwhile.
 */
export function ViewerPresenceReconnectingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <StandalonePage
      viewport={viewport}
      state="default"
      screen={presencePath + "/reconnecting"}
      presence={{ people: manyPeople, reconnecting: true }}
    />
  );
}
