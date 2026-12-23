import { useRef } from "react";

import { Pending } from "../../components/page-parts";
import { StatePlaceholder } from "../../components/placeholders";
import { useConfiguration } from "../../data/configuration-provider";
import { useDocumentTitle } from "../../layout/document-title";
import { AccountMenuWait, SignInControl } from "../../viewer/account-menu";
import { routeWaitShowsNewBranch } from "../../viewer/agent/new-branch-access";
import { SlotBar } from "../../viewer/bar";
import { CompactBarProvider, useViewerBarWidth } from "../../viewer/bar-width";
import { BarAction } from "../../viewer/chrome";
import {
  AccountTriggerWait,
  ProjectTriggerWait,
  PublicationSlotWait,
} from "../../viewer/chrome-wait";
import type { ViewerSlots } from "../../viewer/host";
import { ViewerStage } from "../../viewer/placeholder";
import { StageCard } from "../../viewer/stage-card";
import type { WaitingIdentity } from "../account/account-shell";

import { ViewerMain } from "./body";
import { MoreMenuWait } from "./more-menu";
import { accountLabel } from "./slots";

/**
 * The cloud controls while the route reads the project, each in its waiting
 * form: the triggers the project names wait as placeholders in their own
 * frames, History, Share and More keep their labels and draw themselves
 * disabled, and the account names the reader once the session read has said
 * who that is, or offers Sign in in its waiting form where nobody is signed
 * in. `newBranch` says whether the reads still to come decide New
 * branch's +.
 */
function waitingSlots(
  identity: WaitingIdentity,
  newBranch: boolean,
): ViewerSlots {
  return {
    project: <ProjectTriggerWait />,
    publication: <PublicationSlotWait newBranch={newBranch} />,
    history: (
      <BarAction label="History" icon="history" slot="history" waiting />
    ),
    share: <BarAction label="Share" tone="secondary" slot="share" waiting />,
    account:
      identity.kind === "signed-in" ? (
        <AccountMenuWait reader={accountLabel(identity.user)} />
      ) : identity.kind === "none" ? (
        <SignInControl />
      ) : (
        <AccountTriggerWait />
      ),
    more: <MoreMenuWait />,
  };
}

/**
 * The viewer route while it reads the project: the cloud frame, because the
 * package viewer appears only once a publication is ready, as the catalogue's
 * project read draws it. The whole frame is one waiting region. The heading's
 * own text, the project and its publication, is the read's to give, so the
 * heading holds `wait`, the read's one name, for screen readers, and the
 * stage's waiting card, whose title would repeat it, draws a bar. `identity`
 * is who the session read has found, once it has answered. The frame measures
 * its own width, as the viewer does, so the bar waits in the composition that
 * the loaded bar draws at that width.
 */
export function ViewerFrameWait({
  wait,
  identity,
}: {
  wait: string;
  identity: WaitingIdentity;
}) {
  const root = useRef<HTMLDivElement>(null);
  const bar = useViewerBarWidth(root);
  const newBranch = routeWaitShowsNewBranch(useConfiguration(), identity);
  useDocumentTitle(wait);
  return (
    <div
      ref={root}
      className="folio-root fo-viewer-screen"
      data-mkc-screen="viewer"
    >
      {bar.probe}
      <CompactBarProvider compact={bar.compact} labels={bar.labels}>
        <ViewerMain beneath={false}>
          <Pending label={wait} labelMode="screen-reader-only">
            {(name) => (
              <>
                <h1 className="fo-sr-only">{name}</h1>
                <ViewerStage
                  bar={<SlotBar slots={waitingSlots(identity, newBranch)} />}
                >
                  <StageCard>
                    <StatePlaceholder size="md" />
                  </StageCard>
                </ViewerStage>
              </>
            )}
          </Pending>
        </ViewerMain>
      </CompactBarProvider>
    </div>
  );
}
