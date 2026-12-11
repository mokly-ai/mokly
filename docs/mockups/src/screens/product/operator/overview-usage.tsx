import type { OverviewTotals } from "../../../fixtures/operator";
import { buildResults, stripeDashboard } from "../../../fixtures/operator";
import { formatCount } from "../charts/format";
import { PartBars } from "../charts/part-bars";
import { DataCard, CardFacts, CardFigure, CardNote } from "../dashboard/card";
import { ExternalLink } from "../page-parts";
import { TextBar } from "../placeholders";

import { successRate } from "./overview-model";

/**
 * The builds of the last 30 days, ranked by how each ended, with Published in
 * the accent and the success rate at the card's head: the builds that published, of the builds
 * that ran to a result. Superseded and cancelled builds stopped before one.
 */
function Builds({
  totals,
  waiting,
}: {
  totals: OverviewTotals;
  waiting: boolean;
}) {
  const whole = buildResults.reduce(
    (sum, result) => sum + totals.builds[result.key],
    0,
  );
  const rate = successRate(totals.builds);
  return (
    <DataCard
      title="Builds"
      meta={
        waiting || whole === 0
          ? "Last 30 days"
          : "Last 30 days · " + formatCount(whole) + " builds"
      }
      {...(waiting
        ? { aside: <TextBar width="3.5em" className="fo-card-figure-value" /> }
        : rate === ""
          ? {}
          : { aside: <CardFigure value={rate} caption="Success rate" /> })}
    >
      {!waiting && whole === 0 ? (
        <CardNote>No builds in the last 30 days.</CardNote>
      ) : (
        <PartBars
          label="Builds by result"
          emphasis="published"
          waiting={waiting}
          parts={buildResults.map((result) => ({
            key: result.key,
            label: result.label,
            count: totals.builds[result.key],
          }))}
        />
      )}
    </DataCard>
  );
}

/**
 * The subscriptions and the seats they bill, with revenue left to the Stripe
 * Dashboard. The stored bytes are the Storage tile's, so the card does not
 * repeat them.
 */
function Billing({
  totals,
  waiting,
}: {
  totals: OverviewTotals;
  waiting: boolean;
}) {
  return (
    <DataCard title="Billing">
      <CardFacts
        waiting={waiting}
        rows={[
          ["Subscriptions", formatCount(totals.subscriptions)],
          ["Editor seats", formatCount(totals.editorSeats)],
          ["Collaborator seats", formatCount(totals.collaboratorSeats)],
          [
            "Revenue",
            <ExternalLink
              key="revenue"
              to={stripeDashboard}
              label="Stripe Dashboard"
            />,
          ],
        ]}
      />
    </DataCard>
  );
}

/** The builds and the billing cards, side by side on a wide page. */
export function OverviewUsage({
  totals,
  waiting,
}: {
  totals: OverviewTotals;
  waiting: boolean;
}) {
  return (
    <div className="fo-dashboard-split">
      <Builds totals={totals} waiting={waiting} />
      <Billing totals={totals} waiting={waiting} />
    </div>
  );
}
