import type { OperatorDay, OperatorOverview } from "../api/types";
import { Pending, Section } from "../components/page-parts";
import { PaneError } from "../components/resource-state";
import { readOperatorOverview } from "../data/operator";
import { useResource } from "../data/use-resource";
import type { Resource } from "../data/use-resource";
import { useCompact } from "../layout/viewport";
import { operatorPath } from "../navigation/paths";
import { NotFoundScreen } from "../screens/app/not-found-screen";

import { calendarDay, count, stripeDashboard } from "./format";
import { overviewTotals, waitingTotals } from "./overview-totals";
import { Counts, NoneYet, OperatorTable, RecordList } from "./parts";
import { OperatorRoute, refusedOperator } from "./route";
import { OperatorSurface, operatorParts } from "./surface";

/**
 * The daily-history columns, with the share of the width each takes. Sign-ups
 * and builds count that day; every other column is the total at the end of
 * the day. A phone keeps the first four: the day and the three that change
 * daily.
 */
const historyColumns = [
  { key: "day", label: "Day", flex: 1, muted: true },
  { key: "users", label: "Users", flex: 1, align: "right" },
  { key: "signUps", label: "Sign-ups", flex: 1, align: "right" },
  { key: "builds", label: "Builds", flex: 1, align: "right" },
  { key: "active", label: "30-day active", flex: 1.4, align: "right" },
  { key: "workspaces", label: "Workspaces", flex: 1.3, align: "right" },
  { key: "projects", label: "Projects", flex: 1.1, align: "right" },
  { key: "publications", label: "Publications", flex: 1.4, align: "right" },
] as const;

const phoneColumns = 4;

/** One stored day as its history row reads. */
function historyRow(day: OperatorDay) {
  return {
    id: day.day,
    cells: {
      day: calendarDay(day.day),
      users: count(day.users),
      signUps: count(day.signUps),
      builds: count(day.builds),
      active: count(day.active30Days),
      workspaces: count(day.workspaces),
      projects: count(day.projects),
      publications: count(day.publications),
    },
  };
}

/**
 * On a phone the overview is also the section's index, as the settings index
 * is, because the layer has no rail: one row for each list. Where each row
 * leads is known before any read, so the rows stay outside the wait.
 */
function PhoneIndex() {
  return (
    <RecordList
      label="Operator sections"
      rows={operatorParts
        .filter((part) => part.id !== "overview")
        .map((part) => ({
          id: part.id,
          title: part.title,
          href: operatorPath(part.id),
        }))}
    />
  );
}

/** The daily history, newest first, or the line before the first count. */
function History({ days }: { days: readonly OperatorDay[] | undefined }) {
  const compact = useCompact();
  const columns = historyColumns.slice(
    0,
    compact ? phoneColumns : historyColumns.length,
  );
  return (
    <Section title="Daily history">
      {days !== undefined && days.length === 0 ? (
        <NoneYet>No daily counts yet.</NoneYet>
      ) : (
        <OperatorTable
          label="Daily history"
          columns={columns}
          rows={(days ?? []).map(historyRow)}
          waiting={days === undefined}
        />
      )}
    </Section>
  );
}

/**
 * The totals now, in two pairs of sections, then the daily history. Revenue
 * stays in Stripe, so the billing section's last row links its Dashboard.
 * Without an overview, every count waits.
 */
function Overview({ overview }: { overview: OperatorOverview | undefined }) {
  const totals = overview ? overviewTotals(overview) : waitingTotals;
  const waiting = overview === undefined;
  return (
    <div className="fo-stack">
      <div className="fo-two-columns">
        <Section title="People">
          <Counts rows={totals.people} waiting={waiting} />
        </Section>
        <Section title="Workspaces">
          <Counts rows={totals.workspaces} waiting={waiting} />
        </Section>
      </div>
      <div className="fo-two-columns">
        <Section title="Builds, 30 days">
          <Counts rows={totals.builds} waiting={waiting} />
        </Section>
        <Section title="Billing and storage">
          <Counts
            rows={totals.billing}
            link={{
              label: "Revenue",
              text: "Stripe Dashboard",
              to: stripeDashboard,
            }}
            waiting={waiting}
          />
        </Section>
      </div>
      <History days={overview?.history} />
    </div>
  );
}

/** The overview in its frame, in the state its read is in. */
function OverviewPane({
  overview,
  onRetry,
}: {
  overview: Resource<OperatorOverview>;
  onRetry: () => void;
}) {
  const compact = useCompact();
  return (
    <OperatorSurface
      part="overview"
      screen="operator-overview"
      title="Overview"
    >
      <div className="fo-stack">
        {compact && <PhoneIndex />}
        {overview.status === "loading" ? (
          <Pending label="Loading the overview" labelMode="screen-reader-only">
            <Overview overview={undefined} />
          </Pending>
        ) : overview.status === "error" ? (
          <PaneError
            title="Overview couldn’t load"
            error={overview.error}
            onRetry={onRetry}
          />
        ) : (
          <Overview overview={overview.value} />
        )}
      </div>
    </OperatorSurface>
  );
}

/** The overview's read, or the not-found screen for a reader it refuses. */
function OverviewRead() {
  const overview = useResource(readOperatorOverview, "operator-overview");
  const state = overview.state;
  if (state.status === "error" && refusedOperator(state.error))
    return <NotFoundScreen />;
  return <OverviewPane overview={state} onRetry={overview.reload} />;
}

/** `/admin`: the totals of every tenant now, and their daily history. */
export function OperatorOverviewScreen() {
  return (
    <OperatorRoute
      waiting={
        <OverviewPane overview={{ status: "loading" }} onRetry={() => {}} />
      }
    >
      {() => <OverviewRead />}
    </OperatorRoute>
  );
}
