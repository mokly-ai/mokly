import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";

import type { Middleware } from "openapi-fetch";

import { api } from "../../api/client";
import type { AgentBranch, Branch } from "../../api/types";
import { branchPath } from "../../navigation/paths";
import { branchRows } from "../../viewer/panels/agent-rows";
import { readRefs } from "../../viewer/panels/ref-rows";
import type { RefRow } from "../../viewer/switcher-row";
import { agentBranch } from "../data/agent-fixtures";

import { branchRow, summary } from "./build-fixtures";

/*
 * The agent branches in the switcher's Branches group, as
 * `viewer-chrome-agent.md` gives them: one row for each name, in the branch
 * list's order after the default branch, where an agent branch's row says
 * what the pill says of its sandbox and opens the branch's own address.
 */

const workspace = "acme";
const project = "catalogue";

type Sandbox = AgentBranch["sandbox"];
const ready = { id: "link", online: true, serve: "ready" } as const;

/** An agent branch of one name, with its sandbox. */
function agent(name: string, sandbox: Sandbox): AgentBranch {
  return agentBranch({ id: name, name, sandbox });
}

/** The switcher's row of one branch, as `readRefs` builds it. */
function refRow(branch: Branch): RefRow {
  return {
    ref: { kind: "branch", name: branch.name },
    title: branch.name,
    ready: branch.latestPublicationId,
    newest: branch.newestPublication,
    newestBuild: branch.newestBuild,
  };
}

/** What a reader sees of each row, and where it leads. */
function shown(rows: ReturnType<typeof branchRows>) {
  return rows.map((row) => [row.title, row.detail, row.status, row.sha]);
}

test("the Branches group lists each agent branch once, after the default branch, among the names in bytewise order", () => {
  const branches = [
    branchRow("main"),
    branchRow("alex/zeta"),
    // An agent branch on GitHub, whose own row says that its build failed.
    branchRow("jo/lisbon-1234", {
      newestBuild: summary({ state: "failed" }),
    }),
    branchRow("topic"),
  ].map(refRow);
  const agents = [
    agent("jo/porto-5678", { state: "starting", step: null, link: null }),
    agent("jo/lisbon-1234", { state: "paused", step: null, link: null }),
    // Sorts before the default branch, which still comes first.
    agent("aaa/new-9012", { state: "running", step: null, link: ready }),
  ];
  const rows = branchRows(
    { branches, agentBranches: agents },
    workspace,
    project,
    undefined,
  );
  assert.deepEqual(shown(rows), [
    ["main", "No publication yet", "neutral", undefined],
    ["aaa/new-9012", "Live", "success", undefined],
    ["alex/zeta", "No publication yet", "neutral", undefined],
    ["jo/lisbon-1234", "Paused", "neutral", undefined],
    ["jo/porto-5678", "Starting", "neutral", undefined],
    ["topic", "No publication yet", "neutral", undefined],
  ]);
  assert.deepEqual(
    rows.map((row) => row.id),
    [
      "branch:main",
      "branch:aaa/new-9012",
      "branch:alex/zeta",
      "branch:jo/lisbon-1234",
      "branch:jo/porto-5678",
      "branch:topic",
    ],
  );
});

test("an agent branch's row says what the pill says of its sandbox and opens the branch's address, unless the reader is on it", () => {
  const cases: [string, Sandbox, string][] = [
    [
      "a starting sandbox",
      { state: "starting", step: null, link: null },
      "Starting",
    ],
    [
      "a starting sandbox whose serve is ready",
      { state: "starting", step: "starting-screens", link: ready },
      "Live",
    ],
    [
      "a running sandbox whose serve is ready",
      { state: "running", step: null, link: ready },
      "Live",
    ],
    [
      "a running sandbox whose link is offline",
      { state: "running", step: null, link: { ...ready, online: false } },
      "Starting",
    ],
    [
      "a running sandbox whose serve starts",
      { state: "running", step: null, link: { ...ready, serve: "starting" } },
      "Starting",
    ],
    ["a paused sandbox", { state: "paused", step: null, link: null }, "Paused"],
    ["a lost sandbox", { state: "lost", step: null, link: null }, "Paused"],
  ];
  for (const [name, sandbox, words] of cases) {
    const [row] = branchRows(
      { branches: [], agentBranches: [agent("jo/lisbon-1234", sandbox)] },
      workspace,
      project,
      undefined,
    );
    assert.deepEqual(
      [row.detail, row.status, row.sha, row.href],
      [
        words,
        words === "Live" ? "success" : "neutral",
        undefined,
        branchPath(workspace, project, "jo/lisbon-1234"),
      ],
      name,
    );
  }
  const [current] = branchRows(
    {
      branches: [],
      agentBranches: [
        agent("jo/lisbon-1234", { state: "running", step: null, link: ready }),
      ],
    },
    workspace,
    project,
    { kind: "branch", name: "jo/lisbon-1234" },
  );
  assert.deepEqual(
    [current.current, current.mark, current.href],
    [true, "Current", undefined],
  );
});

/** Answer the switcher's three reads by their path, with `agents` for the agent branches. */
function answerReads(t: TestContext, agents: Response) {
  const page = (items: unknown[]) => Response.json({ items, nextCursor: null });
  const mock: Middleware = {
    onRequest({ request }) {
      const path = new URL(request.url).pathname;
      if (path.endsWith("/agent-branches")) return agents;
      if (path.endsWith("/branches")) return page([branchRow("main")]);
      if (path.endsWith("/pull-requests")) return page([]);
      return new Response(null, { status: 500 });
    },
  };
  api.use(mock);
  t.after(() => api.eject(mock));
}

test("a failed read of the agent branches lists the other branches as a project without agent branches does", async (t) => {
  answerReads(
    t,
    Response.json(
      {
        error: {
          code: "not-found",
          reason: "not-found",
          message: "Not found.",
          request_id: "agents",
        },
      },
      { status: 404 },
    ),
  );
  const refs = await readRefs("project");
  assert.deepEqual(
    {
      branches: refs.branches.map((row) => row.title),
      agentBranches: refs.agentBranches,
      truncated: refs.truncated,
    },
    { branches: ["main"], agentBranches: [], truncated: false },
  );
});
