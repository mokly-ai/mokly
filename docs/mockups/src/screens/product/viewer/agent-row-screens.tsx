import type { Viewport } from "@mokly/mokly";

import { members } from "../../../fixtures/product";

import { namedReader } from "./account-trigger";
import { BranchPanel, FinishedPanel, pushedHead } from "./agent-branch-panel";
import { AgentPage } from "./agent-page";
import { DraftState } from "./agent-session-panels";
import { agentPath } from "./agent-tabs";

/**
 * The drawings of the tab row of Cal's agent branch beside the session
 * history, the home of hidden tabs: a hide that Mokly refused, and the tab
 * of a reader who hid every tab, a reviewer's and Cal's own. Each is one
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
      panel={<FinishedPanel viewport={viewport} screen={screen} rowRefused />}
      edited
    />
  );
}

/**
 * Sam, a reviewer, hid every tab: the row holds only the session history,
 * which shows a tab again, the branch line stays with nothing offered of
 * the pull request, and the body and what stands under it stay empty,
 * because a reviewer gets no draft.
 */
export function AgentReviewerHiddenScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  const screen = agentPath + "/reviewer/hidden";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      account={namedReader(members[2])}
      access="read"
      panel={
        <BranchPanel
          viewport={viewport}
          head={{
            ...pushedHead(screen),
            tabs: [],
            pullRequest: "none",
            newSession: false,
          }}
          under={{ kind: "none" }}
        >
          {null}
        </BranchPanel>
      }
      edited
    />
  );
}

/**
 * Cal hid every tab, so the draft, Untitled, is the row's only tab, with no
 * ×, because it would come back at once: + and the session history stand
 * at the row's end, the body shows the draft's empty session, and the
 * composer stands under it. The branch line offers Open pull request.
 */
export function AgentDraftHiddenScreen({ viewport }: { viewport: Viewport }) {
  const screen = agentPath + "/draft/hidden";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      panel={
        <BranchPanel
          viewport={viewport}
          head={{
            ...pushedHead(screen),
            tabs: [{ session: "draft" }],
            closable: false,
          }}
        >
          <DraftState />
        </BranchPanel>
      }
      edited
    />
  );
}
