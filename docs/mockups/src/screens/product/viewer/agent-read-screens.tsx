import type { Viewport } from "@mokly/mokly";
import { AgentFailure } from "@mokly/ui/agent-log";
import { AgentTabState } from "@mokly/ui/agent-tab";

import { ErrorDetails } from "../../../components/error-details";
import { agentCopy } from "../../../fixtures/agent-copy";
import { agentBranch } from "../../../fixtures/agent-session";
import { failureReference } from "../../../fixtures/product-states";
import { Action, Pending } from "../page-parts";
import { GlyphPlaceholder } from "../placeholders";

import { AgentPage } from "./agent-page";
import type { ShownBranch } from "./agent-page";
import { AgentPanel } from "./agent-panel";
import { agentPath } from "./agent-tabs";

/**
 * The drawings of the Agent tab's read of the shown branch, beside the
 * canonical drawing: the read while it runs, and the read that failed. The
 * head and what stands under the body depend on the answer, so the tab
 * draws neither, and the pill and the stage keep the branch's newest
 * publication until the read answers. Each is one screen component that
 * renders in both viewports.
 */

/** The drawing of the read while it runs, which Try again reads again. */
const readingPath = agentPath + "/reading";

/**
 * Cal's agent branch with its newest publication, as the pill names it and
 * the stage shows it, with the session's pushed edit.
 */
const agentPublication: ShownBranch = {
  name: agentBranch.name,
  ...agentBranch.publication,
};

/**
 * The read while it runs: the tab's state part in its placeholder form,
 * inside the waiting region's pass-through form, which draws no box, so the
 * part centres itself in the body as the tab's other states do. Its glyph tile is a placeholder, and its title is the read's name,
 * which the part takes as its own text, so the region names the read once.
 */
function ReadingPanel({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPanel viewport={viewport} under={{ kind: "none" }}>
      <Pending label={agentCopy.reading} labelMode="part-text" passThrough>
        {(name) => <AgentTabState glyph={<GlyphPlaceholder />} title={name} />}
      </Pending>
    </AgentPanel>
  );
}

/**
 * The read that failed: the package's failure block, announced as an alert,
 * with Try again, which reads the branch again, and Details with the
 * reference Mokly answered with, centred in the body where the state part
 * stands.
 */
function UnreadablePanel({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPanel viewport={viewport} under={{ kind: "none" }}>
      <div className="fo-agent-tab-failure">
        <AgentFailure
          title={agentCopy.readFailed}
          details={<ErrorDetails reference={failureReference} />}
          action={
            <Action
              instance="agent-read-retry"
              label={agentCopy.retry}
              tone="secondary"
              size="sm"
              icon="retry"
              to={readingPath}
            />
          }
        />
      </div>
    </AgentPanel>
  );
}

/** Cal opened the Agent tab on his agent branch, and the tab reads it. */
export function AgentReadingScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={readingPath}
      stage={{ kind: "published", branch: agentPublication }}
      panel={<ReadingPanel viewport={viewport} />}
    />
  );
}

/** The same branch after the tab's read failed. */
export function AgentUnreadableScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/unreadable"}
      stage={{ kind: "published", branch: agentPublication }}
      panel={<UnreadablePanel viewport={viewport} />}
    />
  );
}
