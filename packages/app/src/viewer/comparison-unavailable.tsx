import { StateMessage } from "../components/page-parts";

import { StageCard } from "./stage-card";

/**
 * The stage overlay's card for a comparison of a private publication. The
 * hosted viewer reads comparison documents without a credential, so asking
 * again cannot open them. The card offers no action, and its line sends the
 * reader to another screen.
 */
export function ComparisonUnavailable() {
  return (
    <StageCard>
      <StateMessage
        title="Comparisons aren’t available for private publications"
        error
      >
        Choose another screen to keep browsing.
      </StateMessage>
    </StageCard>
  );
}
