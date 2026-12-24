import { MockLink } from "@mokly/mokly";
import type { Viewport } from "@mokly/mokly";

import { CatalogueLinks } from "../../../components/catalogue-links";
import { members, sample } from "../../../fixtures/product";
import { denseViewerChrome } from "../../../fixtures/product-states";

import { addressReader, namedReader } from "./account-trigger";
import { HistoryHovered } from "./bar-actions";
import {
  StageFailed,
  StageWorkspaceUnreadable,
  StageUnreadable,
} from "./stage";
import {
  StageAccessBlocked,
  StageAccessRefused,
  StageOpening,
} from "./stage-access";
import { StandalonePage, failedMeta } from "./standalone-page";
import {
  StagePlanRequired,
  StagePlanRequiredReader,
} from "./unpublished-stage";

export function ViewerStandaloneScreen({ viewport }: { viewport: Viewport }) {
  return <StandalonePage viewport={viewport} state="default" />;
}

/**
 * The branch with nothing published, read by Sam, a reviewer, in a deployment
 * that runs no branch sandboxes: the stage starts no sandbox and reads one
 * line, and his bar has no New branch's +.
 */
export function ViewerStandaloneEmptyScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <StandalonePage
      viewport={viewport}
      state="empty"
      account={namedReader(members[2])}
      access="none"
    />
  );
}

export function ViewerStandaloneLoadingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <StandalonePage viewport={viewport} state="loading" />;
}

export function ViewerStandaloneErrorScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <>
      <StandalonePage viewport={viewport} state="error" />
      <CatalogueLinks>
        <MockLink to="app/viewer/branch/version">
          Viewer version failure
        </MockLink>
      </CatalogueLinks>
    </>
  );
}

/**
 * The bar naming a reader who has not set a display name, which is every
 * account until somebody does. The long workspace name proves that desktop
 * truncation keeps every action on one row, and the avatar shows the
 * address's initials with the whole address as its name and tooltip. The
 * compact label keeps the address's local part.
 */
export function ViewerStandaloneAccountScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <StandalonePage
      viewport={viewport}
      state="default"
      screen="app/viewer/branch/account"
      workspace={denseViewerChrome.workspace}
      project={sample.project}
      account={addressReader(denseViewerChrome.email, viewport === "mobile")}
    />
  );
}

/**
 * The read that would have produced the publication failed. The address named
 * one, so the stage says so rather than naming the project; the chrome has no
 * reference to show, because resolving it is what did not happen.
 */
export function ViewerStandaloneUnreadableScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <StandalonePage
      viewport={viewport}
      state="error"
      screen="app/viewer/branch/unreadable"
      reference="This project"
      publicationMeta={{}}
      stage={<StageUnreadable />}
    />
  );
}

/** A publication that never arrived, opened as the details it does have. */
export function ViewerStandaloneFailedScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <StandalonePage
      viewport={viewport}
      state="error"
      screen="app/viewer/branch/failed"
      publicationMeta={failedMeta}
      stage={<StageFailed />}
    />
  );
}

/**
 * A newer publication has arrived on the branch the reader is inside. They stay
 * where they are until they say otherwise, because moving a reader off the
 * publication they are studying loses their place in it, so the chrome offers
 * the way there and nothing moves on its own.
 */
export function ViewerStandaloneLatestScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <StandalonePage
      viewport={viewport}
      state="default"
      screen="app/viewer/branch/latest"
      latest
    />
  );
}

/**
 * The full bar with the pointer on History, whose key tooltip names the
 * control and its key. A phone has no hover, so it draws the bar at rest.
 */
export function ViewerStandaloneHistoryHintScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <HistoryHovered.Provider value={viewport === "desktop"}>
      <StandalonePage
        viewport={viewport}
        state="default"
        screen="app/viewer/branch/history-hint"
      />
    </HistoryHovered.Provider>
  );
}

/**
 * The three answers the publication's own host can give before its catalogue
 * mounts. A ready publication is still behind the host's own credential, so
 * the chrome stays and the stage says where the reader stands.
 */
export function ViewerStandaloneCatalogueScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <StandalonePage
      viewport={viewport}
      state="default"
      screen="app/viewer/branch/catalogue"
      stage={<StageAccessBlocked />}
    />
  );
}

/** The exchange with the publication's host, while it is still in flight. */
export function ViewerStandaloneCatalogueLoadingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <StandalonePage
      viewport={viewport}
      state="default"
      screen="app/viewer/branch/catalogue/loading"
      stage={<StageOpening />}
    />
  );
}

/** The host refused the credential, which another press can still fix. */
export function ViewerStandaloneCatalogueErrorScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <StandalonePage
      viewport={viewport}
      state="default"
      screen="app/viewer/branch/catalogue/error"
      stage={<StageAccessRefused />}
    />
  );
}

/**
 * The same branch in a private project the free plan publishes nothing to.
 * A private project on Free starts no branch either, so this page and the
 * other pages of that project draw no New branch's +.
 */
export function ViewerStandalonePlanScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <StandalonePage
      viewport={viewport}
      state="empty"
      screen="app/viewer/branch/plan"
      unpublished={<StagePlanRequired page="branch" />}
      access="read"
    />
  );
}

/** The same project read by everyone who cannot upgrade it themselves. */
export function ViewerStandalonePlanReaderScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <StandalonePage
      viewport={viewport}
      state="empty"
      screen="app/viewer/branch/plan-reader"
      unpublished={<StagePlanRequiredReader />}
      access="read"
    />
  );
}

/**
 * The same private project while its workspace ownership cannot be read.
 * The project capability already refused publishing; the ownership read only
 * decides whether this reader is offered Upgrade. The stage names the failed
 * read and keeps the switcher the chrome already holds.
 */
export function ViewerStandaloneWorkspaceUnreadableScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <StandalonePage
      viewport={viewport}
      state="error"
      screen="app/viewer/branch/workspace-unreadable"
      publicationMeta={{}}
      stage={<StageWorkspaceUnreadable />}
      access="read"
    />
  );
}
