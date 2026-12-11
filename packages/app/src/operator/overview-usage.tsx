import type { OperatorOverview } from "../api/types";
import { formatCount } from "../components/charts/format";
import { PartBars } from "../components/charts/part-bars";
import {
  CardFacts,
  CardFigure,
  CardNote,
  DataCard,
} from "../components/dashboard/card";
import { ListTable } from "../components/dashboard/list-table";
import { ExternalLink } from "../components/page-parts";
import { TextBar } from "../components/placeholders";

import { calendarDay, counted, stripeDashboard } from "./format";
import { buildResults, successRate } from "./overview-model";

/** How many of the newest stored days the history table lists. */
export const historyRows = 14;

/**
 * The builds of the last 30 days, ranked by how each ended, with Published in
 * the accent and the success rate at the card's head. Without an overview,
 * the card waits.
 */
function Builds({ overview }: { overview: OperatorOverview | undefined }) {
  const builds = overview?.builds;
  const whole =
    builds === undefined
      ? 0
      : buildResults.reduce((sum, result) => sum + builds[result.key], 0);
  const rate = builds === undefined ? undefined : successRate(builds);
  return (
    <DataCard
      title="Builds"
      meta={
        builds === undefined || whole === 0
          ? "Last 30 days"
          : "Last 30 days · " + counted(whole, "build")
      }
      {...(builds === undefined
        ? { aside: <TextBar width="3.5em" className="fo-card-figure-value" /> }
        : rate === undefined
          ? {}
          : { aside: <CardFigure value={rate} caption="Success rate" /> })}
    >
      {builds !== undefined && whole === 0 ? (
        <CardNote>No builds in the last 30 days.</CardNote>
      ) : (
        <PartBars
          label="Builds by result"
          emphasis="published"
          waiting={builds === undefined}
          parts={buildResults.map((result) => ({
            key: result.key,
            label: result.label,
            count: builds?.[result.key] ?? 0,
          }))}
        />
      )}
    </DataCard>
  );
}

/**
 * The subscriptions and the seats they bill, with revenue left to the Stripe
 * Dashboard. The stored bytes are the Storage tile's.
 */
function Billing({ overview }: { overview: OperatorOverview | undefined }) {
  const billing = overview?.billing;
  return (
    <DataCard title="Billing">
      <CardFacts
        waiting={billing === undefined}
        rows={[
          ["Subscriptions", formatCount(billing?.subscriptions ?? 0)],
          ["Editor seats", formatCount(billing?.editorSeats ?? 0)],
          ["Collaborator seats", formatCount(billing?.collaboratorSeats ?? 0)],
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
  overview,
}: {
  overview: OperatorOverview | undefined;
}) {
  return (
    <div className="fo-dashboard-split">
      <Builds overview={overview} />
      <Billing overview={overview} />
    </div>
  );
}

/** The daily history's columns; a phone keeps the first four. */
const historyColumns = [
  { key: "day", label: "Day" },
  { key: "users", label: "Users", numeric: true },
  { key: "signUps", label: "Sign-ups", numeric: true },
  { key: "builds", label: "Builds", numeric: true },
  { key: "active", label: "30-day active", numeric: true },
  { key: "workspaces", label: "Workspaces", numeric: true },
  { key: "projects", label: "Projects", numeric: true },
  { key: "publications", label: "Publications", numeric: true },
] as const;

/**
 * The exact counts of the 14 newest stored days, newest first. Sign-ups and
 * builds count that day; every other column is the total at the end of it.
 */
export function OverviewHistory({
  history,
}: {
  history: OperatorOverview["history"] | undefined;
}) {
  return (
    <DataCard
      title="Daily history"
      meta={"Last " + historyRows + " days"}
      flush
    >
      {history !== undefined && history.length === 0 ? (
        <CardNote>No daily counts yet.</CardNote>
      ) : (
        <ListTable
          label="Daily history"
          layout="history"
          waiting={history === undefined}
          columns={historyColumns}
          rows={(history ?? []).slice(0, historyRows).map((day) => ({
            id: day.day,
            cells: {
              day: calendarDay(day.day),
              users: formatCount(day.users),
              signUps: formatCount(day.signUps),
              builds: formatCount(day.builds),
              active: formatCount(day.active30Days),
              workspaces: formatCount(day.workspaces),
              projects: formatCount(day.projects),
              publications: formatCount(day.publications),
            },
          }))}
        />
      )}
    </DataCard>
  );
}
