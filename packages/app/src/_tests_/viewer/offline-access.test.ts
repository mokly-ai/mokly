import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent } from "@testing-library/react";

import type { ViewerEntry } from "../../viewer/entry";

import { publication } from "./fixtures";
import { liveSession, liveStage } from "./live-session-fixture";

/*
 * An access check that meets the offline link of a running sandbox, as
 * `viewer-chrome-live-stage.md` gives it: the link's return starts the check
 * again, with and without stored screens under the live ones.
 */

const liveOrigin = "https://s-session.catalogues.example";
const storedOrigin = "https://p-stored.catalogues.example";
const card = "Live screens couldn’t open";

/** One read of the agent branch, whose link is online or offline. */
function agentRead(online: boolean): ViewerEntry {
  assert.equal(liveStage.kind, "agent-branch");
  const { branch } = liveStage;
  const link = { id: "link", online, serve: "ready" } as const;
  return {
    ...liveStage,
    branch: { ...branch, sandbox: { ...branch.sandbox, link } },
  };
}

/** One read of the view sandbox of the stored screens on the stage. */
function storedRead(online: boolean): ViewerEntry {
  const stored = publication({ catalogueUrl: storedOrigin });
  const reference = { kind: "branch", name: "main" } as const;
  const commit = stored.headSha;
  const link = { id: "link", online, serve: "ready" } as const;
  return {
    kind: "view-sandbox",
    reference,
    commit,
    stored,
    sandbox: {
      kind: "live",
      sandbox: {
        id: "view",
        projectId: "project",
        reference,
        commit,
        headSha: commit,
        sandbox: { state: "running", step: null, link },
      },
    },
  };
}

test("an access check that an offline link refused starts again when the link is back", async (t) => {
  const host = liveSession(t, { confirmStatus: 503 });
  const stage = await host.mount(false, agentRead(true));
  stage.getByText(card);

  await stage.change(agentRead(false));
  stage.getByText(card);
  assert.equal(host.grants(), 1);

  await stage.change(agentRead(true));
  assert.ok(stage.queryByText(card) === null, "The card is gone");
  assert.ok(stage.shell());
  assert.equal(host.grants(), 2);
});

test("over stored screens, an access check that an offline link refused starts again when the link is back", async (t) => {
  const host = liveSession(t, { confirmStatus: 503 });
  const stage = await host.mount(false, storedRead(true));
  assert.deepEqual(stage.frameOrigins(), [storedOrigin]);
  assert.equal(stage.liveStart()?.state, "failed");

  await stage.change(storedRead(false));
  assert.equal(stage.liveStart()?.state, "failed");
  assert.equal(host.grants(), 1);

  await stage.change(storedRead(true));
  assert.deepEqual(stage.frameOrigins(), [liveOrigin]);
  assert.equal(host.grants(), 2);
});

test("each return of the link starts one access check, also when no read saw it offline", async (t) => {
  const host = liveSession(t, { refusedGrants: [1, 2, 3, 4] });
  const stage = await host.mount(false, agentRead(true));
  assert.equal(host.grants(), 1);

  await stage.change(agentRead(true));
  assert.equal(host.grants(), 2);
  await stage.change(agentRead(true));
  assert.equal(host.grants(), 2, "The return started its one check");

  await stage.change(agentRead(false));
  await stage.change(agentRead(true));
  assert.equal(host.grants(), 3);

  const retry = stage.getByRole("button", { name: "Try again" });
  await act(async () => fireEvent.click(retry));
  assert.equal(host.grants(), 4);
  await stage.change(agentRead(true));
  assert.equal(host.grants(), 5);
  assert.ok(stage.shell());
});

test("the link's return starts no access check after another refusal", async (t) => {
  const host = liveSession(t, { confirmStatus: 404 });
  const stage = await host.mount(false, agentRead(true));
  await stage.change(agentRead(false));
  await stage.change(agentRead(true));
  assert.equal(host.grants(), 1);
  stage.getByText(card);
});
