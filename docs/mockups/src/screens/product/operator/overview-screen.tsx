import type { Viewport } from "@mokly/mokly";

import {
  newestCount,
  operatorFreshTotals,
  operatorTotals,
} from "../../../fixtures/operator";
import type { ScreenState } from "../../../fixtures/product-states";
import { stateScreenPath } from "../../../fixtures/product-states";
import { MetricTile } from "../dashboard/metric-tile";
import { Pending } from "../page-parts";
import { TextBar } from "../placeholders";

import { OverviewHistory } from "./overview-history";
import { overviewTiles } from "./overview-model";
import { OverviewTrends } from "./overview-trends";
import { OverviewUsage } from "./overview-usage";
import { RecordList } from "./parts";
import { ReadFailed } from "./record-states";
import { OperatorSurface, operatorPath, operatorPanes } from "./surface";

/**
 * On a phone the overview is also the section's index, as the settings index
 * is, because the page has no rail: one row for each list. Where each row
 * leads is known before any read, so the rows stay outside the wait.
 */
function PhoneIndex() {
  return (
    <RecordList
      label="Operator sections"
      instance="operator-index"
      rows={operatorPanes
        .filter((pane) => pane.id !== "overview")
        .map((pane) => ({
          id: pane.id,
          title: pane.title,
          to: operatorPath(pane.id),
        }))}
    />
  );
}

/**
 * The overview: four tiles of the totals with their trends, the trends of
 * sign-ups and active users, the builds and the billing,
 * then the exact daily history. A fresh environment draws its totals with no
 * change or trend, and each history card says that nothing is counted yet.
 */
function Overview({ state }: { state: ScreenState }) {
  const waiting = state === "loading";
  const stored = state !== "empty";
  const totals = stored ? operatorTotals : operatorFreshTotals;
  return (
    <div className="fo-dashboard">
      <div className="fo-tiles">
        {overviewTiles(totals, stored).map((tile) => (
          <MetricTile key={tile.label} {...tile} waiting={waiting} />
        ))}
      </div>
      <OverviewTrends stored={stored} waiting={waiting} />
      <OverviewUsage totals={totals} waiting={waiting} />
      <OverviewHistory stored={stored} waiting={waiting} />
    </div>
  );
}

/** The header's line: the newest stored day, which the read supplies. */
function lede(state: ScreenState) {
  if (state === "loading") return <TextBar width="12em" />;
  if (state === "default") return "Last daily count " + newestCount;
  return undefined;
}

function OverviewPane({
  viewport,
  state,
}: {
  viewport: Viewport;
  state: ScreenState;
}) {
  const line = lede(state);
  return (
    <OperatorSurface
      pane="overview"
      viewport={viewport}
      title="Overview"
      {...(line === undefined ? {} : { lede: line })}
      screen={stateScreenPath(operatorPath("overview"), state)}
    >
      {viewport === "mobile" && <PhoneIndex />}
      {state === "loading" ? (
        <Pending label="Loading the overview" labelMode="screen-reader-only">
          <Overview state={state} />
        </Pending>
      ) : state === "error" ? (
        <ReadFailed
          title="Overview couldn’t load"
          retry={operatorPath("overview")}
        />
      ) : (
        <Overview state={state} />
      )}
    </OperatorSurface>
  );
}

export function OperatorOverviewScreen({ viewport }: { viewport: Viewport }) {
  return <OverviewPane viewport={viewport} state="default" />;
}

/** A fresh environment, before the daily job has counted once. */
export function OperatorOverviewEmptyScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <OverviewPane viewport={viewport} state="empty" />;
}

export function OperatorOverviewLoadingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <OverviewPane viewport={viewport} state="loading" />;
}

export function OperatorOverviewErrorScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <OverviewPane viewport={viewport} state="error" />;
}
