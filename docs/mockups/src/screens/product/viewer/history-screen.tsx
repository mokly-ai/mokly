import type { Viewport } from "@mokly/mokly";

import type { HistoryEntry } from "../../../fixtures/build-history";
import {
  olderCurrentTime,
  referenceHistory,
} from "../../../fixtures/build-history";
import type { ScreenState } from "../../../fixtures/product-states";
import { failureReference } from "../../../fixtures/product-states";
import { publication, publicationTones } from "../../../fixtures/publications";
import { Action, Pending, StateMessage } from "../page-parts";

import { PanelList } from "./panel-rows";
import type { PanelRow } from "./panel-rows";
import { ViewerPanelScreen } from "./screen";

const title = "Publication history";

/**
 * Where a row leads: a build opens its own details, and a publication opens
 * the branch at its commit, never the publication. A ready one shows itself
 * there, and a failed one leaves the commit to its view sandbox.
 */
function destination(entry: HistoryEntry) {
  if (entry.kind === "publication" && entry.current) return {};
  if (entry.kind === "build")
    return {
      to:
        entry.state === "failed"
          ? "product/viewer/standalone/build/failed"
          : "product/viewer/standalone/build",
    };
  return entry.state === "failed"
    ? { to: "product/viewer/standalone/live/commit" }
    : { to: "product/viewer/standalone" };
}

/** What one row says it is, in the words publications and builds share. */
function detail(entry: HistoryEntry): string {
  if (entry.kind === "publication" && entry.current)
    return "Current publication";
  if (entry.state === "failed") return "Unable to publish";
  if (entry.state === "publishing") return "Publishing now";
  return "Ready";
}

/**
 * Newest first. The head of the publications is where the reader already is,
 * so it carries no destination and takes the neutral fill, and its state
 * line already says Current publication. A row says when Mokly admitted the
 * publication or created the build, what became of it and which commit it
 * came from: everything `listHistory` returns about one, and it returns no
 * author. A build reads Publishing now or Unable to publish, exactly as a
 * publication does, and opens its own details.
 */
const rows = referenceHistory.map((entry): PanelRow => ({
  id: entry.kind + "-" + entry.sha,
  title: entry.time,
  detail: detail(entry),
  status: publicationTones[entry.state],
  sha: entry.sha,
  current: entry.kind === "publication" && entry.current === true,
  ...destination(entry),
}));

/**
 * History for an open publication older than every entry of its page: the
 * page holds only newer entries, so the open publication's row stands first,
 * pinned above a rule, and History always names the publication the stage
 * shows.
 */
const olderRows: readonly PanelRow[] = [
  ...rows.flatMap((row) =>
    row.waiting || !row.current
      ? []
      : [{ ...row, title: olderCurrentTime, pinned: true }],
  ),
  ...rows.filter((row) => !row.current),
];

function HistoryPage({
  state,
  viewport,
  older = false,
}: {
  state: ScreenState;
  viewport: Viewport;
  /** Whether the open publication is older than the page that History reads. */
  older?: boolean;
}) {
  return (
    <ViewerPanelScreen
      id={older ? "product/viewer/history/older" : "product/viewer/history"}
      state={state}
      viewport={viewport}
      title={title}
      subtitle={publication.branch}
      close="product/viewer/standalone"
    >
      <div className="fo-panel-stack">
        {state === "loading" ? (
          // The list draws one placeholder row in the row's own frame. No
          // text place here is the read's, so it is named for screen readers.
          <Pending
            label="Loading publication history"
            labelMode="screen-reader-only"
          >
            <PanelList
              label={"Publications of " + publication.branch}
              rows={[
                {
                  id: "waiting",
                  title: "",
                  detail: "",
                  status: "neutral",
                  sha: "",
                  waiting: true,
                },
              ]}
            />
          </Pending>
        ) : state === "error" ? (
          <StateMessage
            title="History couldn’t load"
            error
            reference={failureReference}
            action={
              <Action
                instance="history-retry"
                label="Try again"
                to="product/viewer/history"
                tone="primary"
                size="md"
                icon="retry"
              />
            }
          />
        ) : state === "empty" ? (
          <StateMessage
            title="No earlier publications"
            icon="branch"
            action={
              <Action
                instance="history-switch"
                label="Choose another branch"
                to="product/viewer/switcher"
                tone="primary"
                size="md"
              />
            }
          />
        ) : (
          <PanelList
            label={"Publications of " + publication.branch}
            rows={older ? olderRows : rows}
          />
        )}
      </div>
    </ViewerPanelScreen>
  );
}

export function ViewerHistoryScreen({ viewport }: { viewport: Viewport }) {
  return <HistoryPage viewport={viewport} state="default" />;
}

export function ViewerHistoryEmptyScreen({ viewport }: { viewport: Viewport }) {
  return <HistoryPage viewport={viewport} state="empty" />;
}

export function ViewerHistoryLoadingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <HistoryPage viewport={viewport} state="loading" />;
}

export function ViewerHistoryErrorScreen({ viewport }: { viewport: Viewport }) {
  return <HistoryPage viewport={viewport} state="error" />;
}

export function ViewerHistoryOlderScreen({ viewport }: { viewport: Viewport }) {
  return <HistoryPage viewport={viewport} state="default" older />;
}
