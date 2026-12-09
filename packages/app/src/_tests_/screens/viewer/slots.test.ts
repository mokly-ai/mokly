import assert from "node:assert/strict";
import { test } from "node:test";

import { renderToStaticMarkup } from "react-dom/server";

import type { PublicationPullRequest } from "../../../api/types";
import type { SlotInput } from "../../../screens/viewer/slots";
import { chromeSubject } from "../../../screens/viewer/subject";
import type { SandboxState } from "../../../viewer/agent/pill-state";
import type { NewBranchPlace } from "../../../viewer/new-branch-trigger";
import "../../server-render";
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
  sandbox?: SandboxState;
  newBranch?: NewBranchPlace;
}

/** The publication slot of the full bar, as static markup. */
async function publicationSlot(drawn: Drawn): Promise<string> {
  const { viewerSlots, barPlacement } = await slots();
  const shown = publication({ pullRequest: drawn.pullRequest });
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
    subject: chromeSubject({
      entry: { kind: "publication", publication: shown },
      publication: shown,
    }),
    ...(drawn.sandbox === undefined ? {} : { sandbox: drawn.sandbox }),
    newBranch: drawn.newBranch ?? { kind: "hidden" },
    view: "all",
    settingsOpen: false,
    placement: barPlacement(false),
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
    account: { onSettings: nothing, onSignOut: nothing, onLeave: nothing },
    onMoreOpen: nothing,
    onAccountOpen: nothing,
  };
  return renderToStaticMarkup(viewerSlots(input).publication);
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

test("a pull request's author leads the publication's state", async () => {
  assert.match(
    await pillTitle("octocat"),
    /^#8 Retain the author login, octocat · Ready · [^·,]+, 76d15b6$/,
  );
});

test("a pull request without an observed author names no author", async () => {
  // An author would lead the phrase, attached by a separator of its own. The
  // phrase leading with the state says nothing was put where the author is
  // not known.
  assert.match(
    await pillTitle(null),
    /^#8 Retain the author login, Ready · [^·,]+, 76d15b6$/,
  );
});

test("on an agent branch the pill says what the sandbox gives the stage, and only Paused names the short SHA", async () => {
  const said = async (sandbox: SandboxState) =>
    titleOf(await publicationSlot({ pullRequest: null, sandbox }));
  assert.equal(await said("live"), "main, Live");
  assert.equal(await said("starting"), "main, Starting");
  assert.equal(await said("paused"), "main, Paused, 76d15b6");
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
