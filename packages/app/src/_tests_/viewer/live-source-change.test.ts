import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent } from "@testing-library/react";

import type { ViewerEntry } from "../../viewer/entry";

import { publication } from "./fixtures";
import {
  liveSession,
  liveStage,
  sessionPaths,
  storedStage,
} from "./live-session-fixture";

const liveOrigin = "https://s-session.catalogues.example";
const storedOrigin = "https://p-stored.catalogues.example";

type Stage = Awaited<ReturnType<ReturnType<typeof liveSession>["mount"]>>;

/** The groups of the catalogue tree that show their entries. */
function openGroups(stage: Stage): number {
  return stage.container.querySelectorAll("details[open]").length;
}

/** Wait until the stage mounts the viewer, which reads the index first. */
async function mounted(stage: Stage): Promise<Element> {
  for (let tries = 0; tries < 100 && !stage.shell(); tries += 1)
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  const shell = stage.shell();
  assert.ok(shell, "The stage mounts the viewer");
  return shell;
}

/** Collapse the catalogue tree, which only the package's store holds. */
async function collapseAll(stage: Stage) {
  assert.ok(openGroups(stage) > 0, "The tree starts open");
  await act(async () =>
    fireEvent.click(stage.getByRole("button", { name: "Collapse all" })),
  );
  assert.equal(openGroups(stage), 0, "Collapse all closes the tree");
}

test("stored screens that change to live screens keep the viewer and its collapsed tree, and stay while the exchange runs", async (t) => {
  const confirmation = Promise.withResolvers<void>();
  t.after(() => confirmation.resolve());
  const host = liveSession(t, { confirmation: confirmation.promise });
  const stage = await host.mount(false, storedStage);
  const shell = await mounted(stage);
  assert.deepEqual(stage.frameOrigins(), [storedOrigin]);
  await collapseAll(stage);

  await stage.change(liveStage);
  assert.deepEqual(host.order, [
    "grant",
    sessionPaths.exchange,
    sessionPaths.index,
  ]);
  assert.ok(stage.shell() === shell, "The old source stays on the stage");
  assert.deepEqual(stage.frameOrigins(), [storedOrigin]);
  assert.equal(stage.queryByText("Opening the catalogue"), null);

  await act(async () => confirmation.resolve());
  assert.ok(stage.shell() === shell, "The same viewer shows the live screens");
  assert.deepEqual(stage.frameOrigins(), [liveOrigin]);
  assert.equal(openGroups(stage), 0, "The tree stays collapsed");
});

test("live screens that change to stored screens keep the viewer and its collapsed tree, and stay while the index loads", async (t) => {
  const index = Promise.withResolvers<void>();
  t.after(() => index.resolve());
  const host = liveSession(t, { storedIndex: index.promise });
  const stage = await host.mount();
  const shell = await mounted(stage);
  assert.deepEqual(stage.frameOrigins(), [liveOrigin]);
  await collapseAll(stage);

  await stage.change(storedStage);
  assert.ok(stage.shell() === shell, "The old source stays on the stage");
  assert.deepEqual(stage.frameOrigins(), [liveOrigin]);
  assert.equal(stage.queryByText("Opening the catalogue"), null);

  await act(async () => index.resolve());
  assert.ok(
    stage.shell() === shell,
    "The same viewer shows the stored screens",
  );
  assert.deepEqual(stage.frameOrigins(), [storedOrigin]);
  assert.equal(openGroups(stage), 0, "The tree stays collapsed");
});

test("a failed live handoff keeps the installed publication and its frame", async (t) => {
  const host = liveSession(t, { detailStatus: 503 });
  const stored = publication({ catalogueUrl: storedOrigin });
  const reference = { kind: "branch", name: "main" } as const;
  const commit = stored.headSha;
  const stage = await host.mount(false, {
    kind: "publication",
    publication: stored,
  });
  const installed = stage.installed();
  const frame = stage.container.querySelector("iframe");
  assert.ok(installed && frame);
  assert.equal(new URL(frame.src).origin, storedOrigin);

  const candidate: ViewerEntry = {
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
        sandbox: { state: "running", step: null, link: null },
      },
    },
  };
  await stage.change(candidate);
  assert.ok(host.order.includes(sessionPaths.detail));
  assert.ok(
    stage.container.querySelector("iframe") === frame,
    "The frame stays",
  );
  assert.ok(stage.installed() === installed, "The source stays installed");
});
