import { MockLink } from "@mokly/mokly";
import type { Viewport } from "@mokly/mokly";

import "../../../../styles/product/viewer-canvas-presence.css";
import { CatalogueLinks } from "../../../components/catalogue-links";
import { manyPeople, menuPerson, twoPeople } from "../../../fixtures/presence";
import { pullRequest } from "../../../fixtures/publications";

import { peoplePath, personMenuPath } from "./presence-menu";
import { compactLabel } from "./published-bar";
import { PullRequestPage } from "./pull-request-page";
import { StandalonePage } from "./standalone-page";

/** The drawing of two people, beside which the other presence states stand. */
export const presencePath = "product/viewer/standalone/presence";

/**
 * The drawing of following, which Follow in a person's menu opens: the
 * reader follows Alex onto the pull request.
 */
export const followingPath = presencePath + "/following";

/** The drawing of many people, over which the menus open. */
export const manyPath = presencePath + "/many";

/**
 * Links below the artboard to what the people open: a person's menu and the
 * list of people. A published slot's control leads nowhere, so the catalogue
 * reaches the menus from here. Alone, the bar draws no people, as the
 * canonical viewer drawing shows.
 */
function PresenceLinks() {
  return (
    <CatalogueLinks>
      <MockLink to={personMenuPath}>A person&rsquo;s menu</MockLink>
      <MockLink to={peoplePath}>People here</MockLink>
      <MockLink to="product/viewer/standalone">Alone</MockLink>
    </CatalogueLinks>
  );
}

/**
 * Two people: Cal reads the branch, and Maya Chen has the same screen open.
 * The bar draws her avatar before History.
 */
export function ViewerPresenceScreen({ viewport }: { viewport: Viewport }) {
  return (
    <>
      <StandalonePage
        viewport={viewport}
        state="default"
        screen={presencePath}
        presence={{ people: twoPeople }}
      />
      <PresenceLinks />
    </>
  );
}

/**
 * Many people: seven others. The full bar draws three avatars and the count
 * of the rest, and the compact bar one control with the first avatar and the
 * count of the rest.
 */
export function ViewerPresenceManyScreen({ viewport }: { viewport: Viewport }) {
  return (
    <>
      <StandalonePage
        viewport={viewport}
        state="default"
        screen={manyPath}
        presence={{ people: manyPeople }}
      />
      <PresenceLinks />
    </>
  );
}

/**
 * Following Alex, who reads the pull request: the reader's view moved with
 * Alex's onto it, so the chrome names the pull request. The bar says whom
 * the reader follows, with Stop, and Alex's avatar carries a ring in Alex's
 * colour. A pan, a zoom, a press on another screen or a key press stops it.
 */
export function ViewerPresenceFollowingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <>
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
      <PresenceLinks />
    </>
  );
}

/**
 * The live channel reconnects: the bar keeps the people it last knew, faded
 * and disabled, with Reconnecting before them, until the channel opens again
 * or their presence expires. Cursors and selections hide meanwhile.
 */
export function ViewerPresenceReconnectingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <>
      <StandalonePage
        viewport={viewport}
        state="default"
        screen={presencePath + "/reconnecting"}
        presence={{ people: manyPeople, reconnecting: true }}
      />
      <PresenceLinks />
    </>
  );
}
