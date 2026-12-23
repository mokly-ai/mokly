import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type {
  AgentBranch,
  Build,
  PublicationPullRequest,
} from "../../../api/types";
import type { SlotInput } from "../../../screens/viewer/slots";
import { chromeSubject } from "../../../screens/viewer/subject";
import { emptyLog } from "../../../viewer/build-log";
import type { AgentBranchEntry } from "../../../viewer/entry";
import type { NewBranchPlace } from "../../../viewer/new-branch-trigger";
import { forget, seen } from "../../press-doubles";
import "../../server-render";
import { agentBranch } from "../../viewer/agent-fixtures";
import { build as buildFixture } from "../../viewer/build-fixtures";
import { publication } from "../../viewer/fixtures";
import { project } from "../../viewer/stage-view-fixtures";

/**
 * The publication slot, loaded after the doubles that stand in for Expo
 * Router and the package Button in Node.
 */
async function slots() {
  const { viewerSlots } = await import("../../../screens/viewer/slots");
  const { barPlacement } = await import("../../../viewer/bar");
  return { viewerSlots, barPlacement };
}

/** The observation of the pull request that produced the publication. */
const observed: PublicationPullRequest = {
  number: 8,
  title: "Retain the author login",
  author: "octocat",
  url: "https://github.com/octocat/Hello-World/pull/8",
};

/** What the slot input varies between the cases of this file. */
interface Drawn {
  pullRequest: PublicationPullRequest | null;
  /** An agent branch's address, whose stage decides what the pill says. */
  agent?: AgentBranchEntry;
  newBranch?: NewBranchPlace;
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
async function slotInput(drawn: Drawn): Promise<SlotInput> {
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
    subject: subjectOf(drawn),
    newBranch: drawn.newBranch ?? { kind: "hidden" },
    overlayOpen: drawn.overlayOpen ?? false,
    agentCurrent: drawn.agentCurrent ?? false,
    placement: barPlacement(false),
    menuOpen: false,
    moreOpen: false,
    accountOpen: false,
    shareable: true,
    refs: {
      projects: ref,
      switcher: ref,
      newBranch: ref,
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
  };
  return input;
}

/** The publication slot of the full bar, as static markup. */
async function publicationSlot(drawn: Drawn): Promise<string> {
  const { viewerSlots } = await slots();
  return renderToStaticMarkup(viewerSlots(await slotInput(drawn)).publication);
}

/** The tooltip of a pill, which holds every word that the pill shows. */
function titleOf(html: string): string {
  const title = /class="fo-canvas-pill" title="([^"]*)"/.exec(html)?.[1];
  assert.ok(title !== undefined, html);
  return title;
}

/**
 * The tooltip of the full bar's publication pill, for a publication whose pull
 * request observation names this author, or none. The tooltip holds every
 * word the pill shows, so it is what the reader can read whole.
 */
async function pillTitle(author: string | null): Promise<string> {
  return titleOf(
    await publicationSlot({ pullRequest: { ...observed, author } }),
  );
}

test("a pull request's pill names its title and short SHA, and no author or state", async () => {
  for (const author of ["octocat", null])
    assert.equal(
      await pillTitle(author),
      "#8 Retain the author login, 76d15b6",
    );
});

test("on an agent branch the pill names the short SHA of a publication on the stage, and nothing of the sandbox", async () => {
  const link = { id: "link", online: true, serve: "ready" } as const;
  const sandbox = (
    state: AgentBranch["sandbox"]["state"],
    online: AgentBranch["sandbox"]["link"] = link,
  ) => ({ state, step: null, link: online });
  const live = { kind: "live" } as const;
  const shown = publication({ pullRequest: null });
  const onStage = { kind: "publication", publication: shown } as const;
  const running = buildFixture({ state: "running", branch: "jo/lima-1a2b" });
  const card = { kind: "build", buildId: running.id, route: false } as const;
  const name = "jo/lima-1a2b";
  const withSha = name + ", 76d15b6";
  const cases: [
    string,
    AgentBranch["sandbox"],
    AgentBranchEntry["stage"],
    string,
  ][] = [
    // The live screens have no commit of their own.
    ["live screens", sandbox("running"), live, name],
    ["live screens while it installs", sandbox("starting"), live, name],
    [
      "live screens over an offline link",
      sandbox("running", { ...link, online: false }),
      live,
      name,
    ],
    ["a start", sandbox("starting", null), onStage, withSha],
    [
      "serve starting",
      sandbox("running", { ...link, serve: "starting" }),
      onStage,
      withSha,
    ],
    ["no link", sandbox("running", null), onStage, withSha],
    ["a pause", sandbox("paused", null), onStage, withSha],
    // Beside the card of a build that the branch's address shows, the pill
    // names no publication.
    ["a loss beside a build card", sandbox("lost", null), card, name],
  ];
  for (const [title, state, stage, said] of cases) {
    const html = await publicationSlot({
      pullRequest: null,
      agent: {
        kind: "agent-branch",
        branch: agentBranch({ name, sandbox: state }),
        stage,
      },
      ...(stage.kind === "build" ? { build: running } : {}),
    });
    assert.equal(titleOf(html), said, title);
  }
});

test("New branch's + joins the pill for a reader who can start a branch, waits with it, and is absent for anyone else", async () => {
  const plus = (html: string) => ({
    joined: html.includes('class="fo-pill-join"'),
    control: html.includes('title="New branch"'),
    waiting: html.includes("fo-new-branch-waiting"),
  });
  const nothing = () => undefined;
  assert.deepEqual(
    plus(
      await publicationSlot({
        pullRequest: null,
        newBranch: { kind: "shown", open: false, onOpen: nothing },
      }),
    ),
    { joined: true, control: true, waiting: false },
  );
  assert.deepEqual(
    plus(
      await publicationSlot({
        pullRequest: null,
        newBranch: { kind: "waiting" },
      }),
    ),
    { joined: true, control: false, waiting: true },
  );
  assert.deepEqual(plus(await publicationSlot({ pullRequest: null })), {
    joined: false,
    control: false,
    waiting: false,
  });
});

test("a reader who is not signed in gets the project's name with no control, and Sign in in the avatar's place", async () => {
  const { viewerSlots } = await slots();
  const signedIn = await slotInput({ pullRequest: null });
  let pressed = 0;
  const input: SlotInput = {
    ...signedIn,
    session: undefined,
    workspace: "acme",
    account: { ...signedIn.account, onSignIn: () => void (pressed += 1) },
  };
  forget();
  const drawn = viewerSlots(input);
  const name = renderToStaticMarkup(drawn.project);
  assert.equal(name.replace(/<[^>]*>/g, ""), "acme / " + project.name);
  assert.equal(seen.buttons.length, 0);
  renderToStaticMarkup(drawn.account);
  assert.deepEqual(
    seen.buttons.map(({ label, tone, testID }) => [label, tone, testID]),
    [["Sign in", "secondary", "viewer-sign-in"]],
  );
  seen.buttons[0]?.onPress?.();
  assert.equal(pressed, 1);
  forget();
  renderToStaticMarkup(viewerSlots(signedIn).account);
  const drawnIds = seen.buttons.map(({ testID }) => testID);
  assert.deepEqual(drawnIds, ["viewer-account"]);
});

test("Share is filled only while no overlay is open, the New branch dialog included, and the Agent tab is not current", async () => {
  const { viewerSlots } = await slots();
  const { ViewerSlotSourceBoundary } =
    await import("../../../viewer/slot-source");
  const tone = async (drawn: Partial<Drawn>) => {
    forget();
    const share = viewerSlots(
      await slotInput({ pullRequest: null, ...drawn }),
    ).share;
    renderToStaticMarkup(
      createElement(ViewerSlotSourceBoundary, {
        source: "package",
        children: share,
      }),
    );
    return seen.buttons.find((button) => button.testID === "viewer-share")
      ?.tone;
  };
  assert.equal(await tone({}), "primary");
  assert.equal(await tone({ overlayOpen: true }), "secondary");
  assert.equal(await tone({ agentCurrent: true }), "secondary");
});
