import type { Viewport } from "@mokly/mokly";

import { members } from "../../../fixtures/product";

import { namedReader } from "./account-trigger";
import { BranchPanel, FinishedPanel, pushedHead } from "./agent-branch-panel";
import { AgentPage } from "./agent-page";
import { DraftState } from "./agent-session-panels";
import {
  agentPath,
  readerTabs,
  reviewerReader,
  starterReader,
} from "./agent-tabs";
import type { TabReader } from "./agent-tabs";

/**
 * The drawings of the tab row of Cal's agent branch beside the session
 * history, the home of hidden tabs: a hide that Mokly refused, and the tab
 * of a reader who hid every tab, a reviewer's and Cal's own, with each one's
 * session history open, which their clocks lead to. Each is one
 * screen component that renders in both viewports.
 */

/**
 * Cal pressed the × of his shown tab while Mokly was busy: the shared busy
 * cause stands directly above the tab row, the row keeps both tabs and the
 * shown tab's ×, and Details stands beneath the row, above the branch line.
 * The log and the composer stay.
 */
export function AgentHistoryRefusedScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  const screen = agentPath + "/history/refused";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: true }}
      panel={<FinishedPanel viewport={viewport} screen={screen} rowRefused />}
    />
  );
}

/**
 * Cal after he hid every tab, whose clock opens his history with both
 * sessions Hidden.
 */
const calHidAll: TabReader = {
  ...starterReader,
  hidden: ["wider", "dark"],
  history: agentPath + "/history/all-hidden",
};

/** Sam after he hid every tab, whose clock opens his own history. */
const samHidAll: TabReader = {
  ...reviewerReader,
  hidden: ["wider", "dark"],
  history: agentPath + "/history/reviewer",
};

/**
 * The tab of a reader who hid every tab, with the session history closed or
 * open. A reader who can start gets the draft, Untitled, as the row's only
 * tab, with no ×, because it would come back at once, the draft's empty
 * session and the composer, and the branch line offers Open pull request. A
 * reviewer gets no draft: the row holds no tab and no +, the branch line
 * offers nothing of the pull request, and the body and what stands under it
 * stay empty.
 */
function HiddenPanel({
  viewport,
  screen,
  reader,
  history,
}: {
  viewport: Viewport;
  screen: string;
  reader: TabReader;
  history: boolean;
}) {
  return (
    <BranchPanel
      viewport={viewport}
      head={{
        ...pushedHead(screen),
        reader,
        tabs: readerTabs(reader),
        history,
        pullRequest: reader.canStart ? "offered" : "none",
      }}
      {...(reader.canStart ? {} : { under: { kind: "none" } })}
    >
      {reader.canStart ? <DraftState /> : null}
    </BranchPanel>
  );
}

/** One drawing of a reader who hid every tab: Cal, or Sam, a reviewer. */
function HiddenPage({
  viewport,
  screen,
  reader,
  history,
}: {
  viewport: Viewport;
  screen: string;
  reader: TabReader;
  history: boolean;
}) {
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: true }}
      {...(reader.canStart
        ? {}
        : { account: namedReader(members[2]), access: "read" as const })}
      panel={
        <HiddenPanel
          viewport={viewport}
          screen={screen}
          reader={reader}
          history={history}
        />
      }
    />
  );
}

/** Sam, a reviewer, hid every tab; his clock opens his own history. */
export function AgentReviewerHiddenScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <HiddenPage
      viewport={viewport}
      screen={agentPath + "/reviewer/hidden"}
      reader={samHidAll}
      history={false}
    />
  );
}

/** Sam's session history open, with both sessions Hidden. */
export function AgentHistoryReviewerScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <HiddenPage
      viewport={viewport}
      screen={samHidAll.history}
      reader={samHidAll}
      history
    />
  );
}

/** Cal hid every tab; his clock opens his own history. */
export function AgentDraftHiddenScreen({ viewport }: { viewport: Viewport }) {
  return (
    <HiddenPage
      viewport={viewport}
      screen={agentPath + "/draft/hidden"}
      reader={calHidAll}
      history={false}
    />
  );
}

/** Cal's session history open after he hid every tab, both sessions Hidden. */
export function AgentHistoryAllHiddenScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <HiddenPage
      viewport={viewport}
      screen={calHidAll.history}
      reader={calHidAll}
      history
    />
  );
}
