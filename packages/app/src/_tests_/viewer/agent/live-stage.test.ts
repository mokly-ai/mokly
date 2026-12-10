import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement, Fragment } from "react";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { AgentBranch } from "../../../api/types";
import { liveStageSlots } from "../../../viewer/agent/live-stage";
import type { AgentBranchEntry } from "../../../viewer/entry";
import { agentBranch } from "../agent-fixtures";
import { publication } from "../fixtures";

/*
 * What an agent branch's stage adds to the viewer: Live after the entry's
 * change status while the shown screens follow the sandbox, and the start
 * branch's screens dimmed under their note while the pill says Starting.
 */

type Sandbox = AgentBranch["sandbox"];
const online = { id: "link", online: true, serve: "ready" } as const;
const sandbox = (state: Sandbox["state"], link: Sandbox["link"] = online) => ({
  state,
  step: null,
  link,
});
const own = publication({ id: "own", branch: "agent/topic" });
const start = publication({ id: "start", branch: "main" });
const live = { kind: "live" } as const;
const on = (shown: typeof own) =>
  ({ kind: "publication", publication: shown }) as const;

/** The words of what the stage adds, as the tag and the cover draw them. */
function added(state: Sandbox, stage: AgentBranchEntry["stage"]) {
  const entry: AgentBranchEntry = {
    kind: "agent-branch",
    branch: agentBranch({ sandbox: state }),
    stage,
  };
  const { tag, cover } = liveStageSlots(entry);
  const text = (node: ReactNode) =>
    node === undefined
      ? undefined
      : renderToStaticMarkup(createElement(Fragment, null, node)).replace(
          /<[^>]*>/g,
          "",
        );
  return { tag: text(tag), cover: text(cover) };
}

test("the stage adds Live while its screens follow the sandbox, and the dimmed start branch's screens under their note while the pill says Starting", () => {
  const note = "Screens of main until the live screens start";
  const offline = { ...online, online: false };
  const cases: [string, Sandbox, AgentBranchEntry["stage"], object][] = [
    ["live screens", sandbox("running"), live, { tag: "Live" }],
    [
      "live screens over an offline link",
      sandbox("running", offline),
      live,
      {},
    ],
    ["the first start", sandbox("starting", null), on(start), { cover: note }],
    [
      "serve starting",
      sandbox("running", { ...online, serve: "starting" }),
      on(start),
      { cover: note },
    ],
    [
      "the start branch's screens over an offline link",
      sandbox("running", offline),
      on(start),
      { cover: note },
    ],
    [
      "a start on the branch's own screens",
      sandbox("starting", null),
      on(own),
      {},
    ],
    ["a pause", sandbox("paused", null), on(start), {}],
  ];
  for (const [name, state, stage, expected] of cases)
    assert.deepEqual(
      added(state, stage),
      { tag: undefined, cover: undefined, ...expected },
      name,
    );
});

test("an address that names a publication adds nothing to the stage", () => {
  assert.deepEqual(
    liveStageSlots({ kind: "publication", publication: start }),
    {},
  );
});
