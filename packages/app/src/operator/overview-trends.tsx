import type { OperatorDay } from "../api/types";
import { formatCount } from "../components/charts/format";
import { BarChart, LineChart } from "../components/charts/time-charts";
import { CardFigure, CardNote, DataCard } from "../components/dashboard/card";
import { TextBar } from "../components/placeholders";

import { calendarDay } from "./format";
import { activeSummary, daySeries, signUpsSummary } from "./overview-model";

/** What a chart card's body says before the first stored day. */
const noCounts = "No daily counts yet.";

/** The span every trend draws. */
const span = "Last 90 days";

/** The newest stored day's figure at a card's head, or its placeholder. */
function Newest({
  day,
  value,
}: {
  day: OperatorDay | undefined;
  value: number;
}) {
  return day === undefined ? (
    <TextBar width="3em" className="fo-card-figure-value" />
  ) : (
    <CardFigure
      value={formatCount(value)}
      caption={"on " + calendarDay(day.day)}
    />
  );
}

/**
 * The two trends of the stored days, side by side: sign-ups per day as
 * columns and 30-day active users as a line, as the catalogue's
 * `overview-trends.tsx` draws them. Each names its newest day at its head,
 * and each chart carries a text summary. Before the first stored day, each
 * card says so in its body. Without a history, the read still runs, and both
 * cards draw their waiting forms.
 */
export function OverviewTrends({
  history,
}: {
  history: readonly OperatorDay[] | undefined;
}) {
  const waiting = history === undefined;
  const stored = waiting || history.length > 0;
  const newest = history?.[0];
  const days = history ?? [];
  return (
    <div className="fo-dashboard-pair">
      <DataCard
        title="Sign-ups per day"
        meta={span}
        {...(stored
          ? { aside: <Newest day={newest} value={newest?.signUps ?? 0} /> }
          : {})}
      >
        {stored ? (
          <BarChart
            days={daySeries(days, "signUps")}
            waiting={waiting}
            summary={signUpsSummary(days)}
          />
        ) : (
          <CardNote>{noCounts}</CardNote>
        )}
      </DataCard>
      <DataCard
        title="30-day active users"
        meta={span}
        {...(stored
          ? { aside: <Newest day={newest} value={newest?.active30Days ?? 0} /> }
          : {})}
      >
        {stored ? (
          <LineChart
            days={daySeries(days, "active30Days")}
            waiting={waiting}
            summary={activeSummary(days)}
          />
        ) : (
          <CardNote>{noCounts}</CardNote>
        )}
      </DataCard>
    </div>
  );
}
