import type { Build, PublicationPullRequest } from "../../../api/types";
import type { SlotInput } from "../../../screens/viewer/slots";
import { chromeSubject } from "../../../screens/viewer/subject";
import type { ShownThread } from "../../../screens/viewer/subject";
import { emptyLog } from "../../../viewer/build-log";
import type { AgentBranchEntry } from "../../../viewer/entry";
import "../../server-render";
import { publication } from "../../viewer/fixtures";
import { project } from "../../viewer/stage-view-fixtures";

/**
 * The publication slot, loaded after the doubles that stand in for Expo
 * Router and the package Button in Node.
 */
export async function slots() {
  const { viewerSlots } = await import("../../../screens/viewer/slots");
  const { barPlacement } = await import("../../../viewer/bar");
  return { viewerSlots, barPlacement };
}

/** The observation of the pull request that produced the publication. */
export const observed: PublicationPullRequest = {
  number: 8,
  title: "Retain the author login",
  author: "octocat",
  url: "https://github.com/octocat/Hello-World/pull/8",
};

/** What the slot input varies between the cases of this file. */
export interface Drawn {
  pullRequest: PublicationPullRequest | null;
  /** An agent branch's address, whose stage decides what the pill says. */
  agent?: AgentBranchEntry;
  /** The thread of the shown branch. */
  thread?: ShownThread;
  /** A build that the branch's address shows while it runs. */
  build?: Build;
  overlayOpen?: boolean;
  agentCurrent?: boolean;
}

/** The subject of one case: an agent branch, a build or a publication. */
function subjectOf(drawn: Drawn): SlotInput["subject"] {
  const shown = publication({ pullRequest: drawn.pullRequest });
  const build = drawn.build
    ? ({ status: "ready", build: drawn.build, log: emptyLog } as const)
    : undefined;
  if (drawn.agent) {
    const { stage } = drawn.agent;
    return chromeSubject({
      entry: drawn.agent,
      ...(stage.kind === "publication"
        ? { publication: stage.publication }
        : {}),
      ...(build ? { build } : {}),
    });
  }
  return drawn.build
    ? chromeSubject({
        entry: { kind: "build", buildId: drawn.build.id, route: false },
        publicationRef: { kind: "branch", name: drawn.build.branch },
        ...(build ? { build } : {}),
      })
    : chromeSubject({
        entry: { kind: "publication", publication: shown },
        publication: shown,
      });
}

/** The slot input of the full bar for one case. */
export async function slotInput(drawn: Drawn): Promise<SlotInput> {
  const { barPlacement } = await slots();
  const nothing = () => undefined;
  const ref = { current: null };
  const input: SlotInput = {
    session: {
      user: {
        id: "00000000-0000-0000-0000-000000000001",
        name: "",
        email: "reader@example.com",
        githubConnected: false,
        githubTokenUsable: false,
      },
      csrfToken: "csrf",
      workspaceIds: [],
    },
    project,
    subject: { ...subjectOf(drawn), thread: drawn.thread },
    overlayOpen: drawn.overlayOpen ?? false,
    agentCurrent: drawn.agentCurrent ?? false,
    placement: barPlacement(false),
    menuOpen: false,
    moreOpen: false,
    accountOpen: false,
    cloudOpen: false,
    shareable: true,
    refs: {
      projects: ref,
      threads: ref,
      newThread: ref,
      history: ref,
      share: ref,
      account: ref,
      more: ref,
    },
    onPanel: nothing,
    account: {
      onSettings: nothing,
      onSignOut: nothing,
      onSignIn: nothing,
      onLeave: nothing,
    },
    onMoreOpen: nothing,
    onAccountOpen: nothing,
    onCloudOpen: nothing,
  };
  return input;
}
