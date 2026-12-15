import { failureReference } from "../../../fixtures/product-states";
import { Action, StateMessage } from "../page-parts";

import { StageCard, StageWait } from "./stage-card";

/**
 * The three answers the publication's own host can give before its catalogue
 * mounts. A ready publication is still behind the host's own credential, so
 * the stage says where the reader stands while the chrome stays. An agent
 * branch's live screens stand behind the session host's own credential in
 * the same way, so its refusal is the same card.
 */

/**
 * A private catalogue is served by its own host, which needs its own
 * credential: the API issues a one-use grant and that host exchanges it for a
 * cookie before the stage mounts anything. The catalogue's index read that
 * follows shows the same card.
 */
export function StageOpening() {
  return <StageWait label="Opening the catalogue" />;
}

/** What each refused host serves, which the card's title names. */
const refusedTitles = {
  publication: "This publication couldn’t open",
  live: "Live screens couldn’t open",
} as const;

/**
 * The host refused the reader's credential; asking again is worth a press.
 * `source` says which host refused it: a publication's, or the session host
 * of an agent branch's live screens.
 */
export function StageAccessRefused({
  source = "publication",
}: {
  source?: keyof typeof refusedTitles;
}) {
  return (
    <StageCard>
      <StateMessage
        title={refusedTitles[source]}
        error
        reference={failureReference}
        action={
          <Action
            instance="stage-access-retry"
            label="Try again"
            tone="primary"
            size="md"
            icon="retry"
          />
        }
      />
    </StageCard>
  );
}

/**
 * The browser keeps the publication host's cookie out of this page, so asking
 * again cannot work. The server-rendered catalogue is offered where document
 * navigation can use that credential: its own first-party tab.
 */
export function StageAccessBlocked() {
  return (
    <StageCard>
      <StateMessage
        title="Open the catalogue in its own tab"
        error
        action={
          <Action
            instance="stage-open-catalogue"
            label="Open catalogue in a new tab"
            tone="primary"
            size="md"
            icon="external"
          />
        }
      />
    </StageCard>
  );
}
