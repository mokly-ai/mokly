import type { Viewport } from "@mokly/mokly";

import type { OperatorTotals } from "../../../fixtures/operator";
import {
  historyColumns,
  operatorFreshTotals,
  operatorHistory,
  operatorTotals,
  stripeDashboard,
} from "../../../fixtures/operator";
import type { ScreenState } from "../../../fixtures/product-states";
import { stateScreenPath } from "../../../fixtures/product-states";
import { Pending, Section } from "../page-parts";

import { Counts, NoneYet, RecordList, RecordTable } from "./parts";
import { ReadFailed } from "./record-states";
import { OperatorSurface, operatorPath, operatorPanes } from "./surface";

/** The columns a phone keeps: the day and the three that change daily. */
const phoneColumns = 4;

/**
 * On a phone the overview is also the section's index, as the settings index
 * is, because the layer has no rail: one row for each list. Where each row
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

/** The daily history, newest first, or the line before the first count. */
function History({
  viewport,
  state,
}: {
  viewport: Viewport;
  state: ScreenState;
}) {
  const columns = historyColumns
    .slice(0, viewport === "mobile" ? phoneColumns : historyColumns.length)
    .map((column) => ({
      ...column,
      ...(column.key === "day" ? { muted: true } : { align: "right" as const }),
    }));
  return (
    <Section title="Daily history">
      {state === "empty" ? (
        <NoneYet>No daily counts yet.</NoneYet>
      ) : (
        <RecordTable
          label="Daily history"
          instance="operator-history"
          columns={columns}
          rows={operatorHistory.map((day) => ({ id: day.day, ...day }))}
          waiting={state === "loading"}
        />
      )}
    </Section>
  );
}

/**
 * The totals now, in two pairs of sections, then the daily history. Revenue
 * stays in Stripe, so the billing section's last row links its Dashboard.
 */
function Overview({
  viewport,
  state,
}: {
  viewport: Viewport;
  state: ScreenState;
}) {
  const totals: OperatorTotals =
    state === "empty" ? operatorFreshTotals : operatorTotals;
  const waiting = state === "loading";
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
      <History viewport={viewport} state={state} />
    </div>
  );
}

function OverviewPane({
  viewport,
  state,
}: {
  viewport: Viewport;
  state: ScreenState;
}) {
  return (
    <OperatorSurface
      pane="overview"
      viewport={viewport}
      title="Overview"
      screen={stateScreenPath(operatorPath("overview"), state)}
    >
      <div className="fo-stack">
        {viewport === "mobile" && <PhoneIndex />}
        {state === "loading" ? (
          <Pending label="Loading the overview" labelMode="screen-reader-only">
            <Overview viewport={viewport} state={state} />
          </Pending>
        ) : state === "error" ? (
          <ReadFailed
            title="Overview couldn’t load"
            retry={operatorPath("overview")}
          />
        ) : (
          <Overview viewport={viewport} state={state} />
        )}
      </div>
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
