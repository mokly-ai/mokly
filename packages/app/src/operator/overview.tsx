import type { OperatorOverview } from "../api/types";
import { MetricTile } from "../components/dashboard/metric-tile";
import { Pending } from "../components/page-parts";
import { TextBar } from "../components/placeholders";
import { PaneError } from "../components/resource-state";
import { readOperatorOverview } from "../data/operator";
import { useResource } from "../data/use-resource";
import type { Resource } from "../data/use-resource";
import { useCompact } from "../layout/viewport";
import { operatorPath } from "../navigation/paths";
import { NotFoundScreen } from "../screens/app/not-found-screen";

import { calendarDay } from "./format";
import { overviewTiles, tileLabels } from "./overview-model";
import { OverviewTrends } from "./overview-trends";
import { OverviewHistory, OverviewUsage } from "./overview-usage";
import { RecordList } from "./parts";
import { OperatorRoute, refusedOperator } from "./route";
import { OperatorSurface, operatorParts } from "./surface";

/**
 * On a phone the overview is also the section's index, as the settings index
 * is, because the page has no rail: one row for each list. Where each row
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

/**
 * The overview, as the catalogue's `overview-screen.tsx` draws it: four
 * tiles of the totals with their trends, the trends of sign-ups and active
 * users, the builds and the billing, then the exact daily history. Without
 * an overview, every part draws its waiting form.
 */
function Overview({ overview }: { overview: OperatorOverview | undefined }) {
  const tiles =
    overview === undefined
      ? tileLabels.map((label) => ({ label, value: "" }))
      : overviewTiles(overview);
  return (
    <div className="fo-dashboard">
      <div className="fo-tiles">
        {tiles.map((tile) => (
          <MetricTile
            key={tile.label}
            {...tile}
            waiting={overview === undefined}
          />
        ))}
      </div>
      <OverviewTrends history={overview?.history} />
      <OverviewUsage overview={overview} />
      <OverviewHistory history={overview?.history} />
    </div>
  );
}

/** The title's line: the newest stored day, which the read supplies. */
function lede(overview: Resource<OperatorOverview>) {
  if (overview.status === "loading") return <TextBar width="12em" />;
  if (overview.status === "error") return undefined;
  const newest = overview.value.history[0];
  return newest === undefined
    ? undefined
    : "Last daily count " + calendarDay(newest.day, true);
}

/** The overview in its page, in the state its read is in. */
function OverviewPane({
  overview,
  onRetry,
}: {
  overview: Resource<OperatorOverview>;
  onRetry: () => void;
}) {
  const compact = useCompact();
  const line = lede(overview);
  return (
    <OperatorSurface
      part="overview"
      screen="operator-overview"
      title="Overview"
      {...(line === undefined ? {} : { lede: line })}
    >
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
