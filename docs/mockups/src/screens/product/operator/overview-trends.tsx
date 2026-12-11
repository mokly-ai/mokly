import { history, newestDay } from "../../../fixtures/operator-history";
import { BarChart } from "../charts/bar-chart";
import { formatCount } from "../charts/format";
import { LineChart } from "../charts/line-chart";
import { DataCard, CardFigure, CardNote } from "../dashboard/card";
import { TextBar } from "../placeholders";

/** What a chart card's body says before the first stored day. */
const noCounts = "No daily counts yet.";

/** The span every trend draws. */
const span = "Last 90 days";

/** The first and the newest stored day, with the year, for a summary. */
const range = (history[0]?.day ?? "") + " to " + newestDay.day + " 2026";

/** The newest stored day's figure at a card's head, or its placeholder. */
function Newest({ value, waiting }: { value: number; waiting: boolean }) {
  return waiting ? (
    <TextBar width="3em" className="fo-card-figure-value" />
  ) : (
    <CardFigure value={formatCount(value)} caption={"on " + newestDay.day} />
  );
}

/**
 * The two trends of the stored days, side by side: sign-ups per day as
 * columns and 30-day active users as a line. Each names its newest day at its
 * head, so the latest value reads without a pointer, and each chart carries a
 * text summary. Before the first stored day, each card says so in its body.
 */
export function OverviewTrends({
  stored,
  waiting,
}: {
  stored: boolean;
  waiting: boolean;
}) {
  const signUps = history.map((day) => ({ day: day.day, value: day.signUps }));
  const active = history.map((day) => ({ day: day.day, value: day.active }));
  const most = Math.max(...signUps.map((day) => day.value));
  const first = history[0] ?? newestDay;
  return (
    <div className="fo-dashboard-pair">
      <DataCard
        title="Sign-ups per day"
        meta={span}
        {...(stored
          ? { aside: <Newest value={newestDay.signUps} waiting={waiting} /> }
          : {})}
      >
        {stored ? (
          <BarChart
            days={signUps}
            waiting={waiting}
            summary={
              "Sign-ups per day, " +
              range +
              ": up to " +
              formatCount(most) +
              " a day, " +
              formatCount(newestDay.signUps) +
              " on " +
              newestDay.day +
              "."
            }
          />
        ) : (
          <CardNote>{noCounts}</CardNote>
        )}
      </DataCard>
      <DataCard
        title="30-day active users"
        meta={span}
        {...(stored
          ? { aside: <Newest value={newestDay.active} waiting={waiting} /> }
          : {})}
      >
        {stored ? (
          <LineChart
            days={active}
            waiting={waiting}
            summary={
              "30-day active users, " +
              range +
              ": " +
              formatCount(first.active) +
              " on " +
              first.day +
              ", rising to " +
              formatCount(newestDay.active) +
              " on " +
              newestDay.day +
              "."
            }
          />
        ) : (
          <CardNote>{noCounts}</CardNote>
        )}
      </DataCard>
    </div>
  );
}
