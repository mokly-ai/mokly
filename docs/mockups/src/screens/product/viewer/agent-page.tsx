import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import "../../../../styles/product/agents.css";
import "../../../../styles/product/agents-composer.css";
import { session } from "../../../fixtures/agent-session";
import { sample } from "../../../fixtures/product";
import { publication } from "../../../fixtures/publications";

import type { AccountLabel } from "./account-trigger";
import { readyDetail } from "./pill";
import type { SessionStage } from "./published-frame";
import type { PublishedSubject } from "./published-slots";
import { ViewerScreen } from "./screen";

/** What the pill says while the stage shows a session's screens. */
const sessionDetail = "Session";

/**
 * The branch that a drawing's bar names: its ready publication, or, while a
 * session is open, the session's screens, which carry no commit of their
 * own yet.
 */
export function branchSubject(
  branch: string,
  inSession: boolean,
): PublishedSubject {
  return inSession
    ? { label: branch, detail: sessionDetail, kind: "branch" }
    : {
        label: branch,
        detail: readyDetail(publication.published),
        sha: publication.sha,
        kind: "branch",
      };
}

/**
 * One drawing of the agents panel: the ready viewer with its Agent control,
 * which opened the right panel on the Agent tab, or the panel's sheet on that
 * tab on a phone, and which is pressed while the tab shows. The canvas keeps
 * its room, because the tab floats over its edge as Inspect does. While a
 * session is open, `stage` puts the session's screens on the canvas and the
 * pill says Session in place of the publication's state. `sheet` says that a
 * phone's sheet is closed, as `panel` draws it.
 */
// status: "ahead" (agent sessions, Claude)
export function AgentPage({
  viewport,
  screen,
  panel,
  stage,
  sheet,
  subject,
  project = sample.project,
  account,
}: {
  viewport: Viewport;
  /** The drawing's own entry path. */
  screen: string;
  panel: ReactNode;
  stage?: SessionStage;
  /** Whether a phone's sheet is open on the tab or closed. */
  sheet?: "open" | "closed";
  /** The reference in the bar, when it is not Cal's branch. */
  subject?: PublishedSubject;
  /** The project in the bar, when it is not Mokly Cloud. */
  project?: string;
  /** Who the bar calls the reader, when it is not Cal. */
  account?: AccountLabel;
}) {
  const shown = subject ?? branchSubject(session.branch, stage !== undefined);
  return (
    <ViewerScreen
      id="product/viewer/standalone"
      state="default"
      screen={screen}
      viewport={viewport}
      project={project}
      {...(account === undefined ? {} : { account })}
      heading={project + " · " + shown.label}
      published
      publishedSubject={shown}
      agent={{
        panel,
        ...(stage === undefined ? {} : { session: stage }),
        ...(sheet === undefined ? {} : { sheet }),
      }}
    />
  );
}
