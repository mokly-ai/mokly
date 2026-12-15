import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";

import type { Middleware } from "openapi-fetch";

import { api } from "../../api/client";
import type { AgentBranch, Branch } from "../../api/types";
import { referencePageLimit } from "../../data/publications";
import { branchPath } from "../../navigation/paths";
import { branchRows } from "../../viewer/panels/agent-rows";
import type { BranchRowPlace } from "../../viewer/panels/agent-rows";
import { branchEntries } from "../../viewer/panels/branch-entries";
import { readRefs } from "../../viewer/panels/ref-rows";
import type { RefRow } from "../../viewer/switcher-row";
import { agentBranch, discoveryLeave } from "../data/agent-fixtures";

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
const running: Sandbox = { state: "running", step: null, link: ready };

/** An agent branch of one name, with its sandbox. */
function agent(name: string, sandbox: Sandbox = running): AgentBranch {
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

/** Where the rows lead from: no reference, no address, a move that does nothing. */
function place(over: Partial<BranchRowPlace> = {}): BranchRowPlace {
  return {
    workspaceSlug: workspace,
    projectSlug: project,
    current: undefined,
    address: undefined,
    follow: () => undefined,
    ...over,
  };
}

/** The rows of one agent branch alone, from `place`. */
function agentRows(branch: AgentBranch, at: BranchRowPlace) {
  return branchRows(branchEntries([], [branch]), at);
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
    agent("aaa/new-9012"),
  ];
  const rows = branchRows(branchEntries(branches, agents), place());
  assert.deepEqual(
    rows.map((row) => [row.id, row.detail, row.status, row.sha]),
    [
      ["branch:main", "No publication yet", "neutral", undefined],
      ["branch:aaa/new-9012", "Live", "success", undefined],
      ["branch:alex/zeta", "No publication yet", "neutral", undefined],
      ["branch:jo/lisbon-1234", "Paused", "neutral", undefined],
      ["branch:jo/porto-5678", "Starting", "neutral", undefined],
      ["branch:topic", "No publication yet", "neutral", undefined],
    ],
  );
});

test("an agent branch's row says what the pill says of its sandbox and opens the branch's address", () => {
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
    ["a running sandbox whose serve is ready", running, "Live"],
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
    const [row] = agentRows(agent("jo/lisbon-1234", sandbox), place());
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
});

test("an agent branch's row says Current only at the branch's own address, and leads there from a saved publication or a build of the branch", () => {
  const lisbon = agent("jo/lisbon-1234");
  const ref = { kind: "branch", name: lisbon.name } as const;
  // A saved publication or a build of the branch names it as the reference
  // that the reader is on, while the address names no reference.
  const [elsewhere] = agentRows(lisbon, place({ current: ref }));
  assert.deepEqual(
    [elsewhere.current, elsewhere.mark, elsewhere.href],
    [undefined, undefined, branchPath(workspace, project, lisbon.name)],
  );
  const [there] = agentRows(lisbon, place({ current: ref, address: ref }));
  assert.deepEqual(
    [there.current, there.mark, there.href],
    [true, "Current", undefined],
  );
});

test("following an agent branch's row names the branch before the move, and a branch's row only moves", () => {
  const moves: string[] = [];
  const rows = branchRows(
    branchEntries([refRow(branchRow("main"))], [agent("jo/lisbon-1234")]),
    place({
      follow: (href) => moves.push("follow " + href),
      onFollowAgent: (branch) => moves.push("agent " + branch),
    }),
  );
  for (const row of rows) row.onFollow?.();
  assert.deepEqual(moves, [
    "follow " + branchPath(workspace, project, "main"),
    "agent jo/lisbon-1234",
    "follow " + branchPath(workspace, project, "jo/lisbon-1234"),
  ]);
});

/** One list page as the API answers it. */
function page(items: unknown[], nextCursor: string | null = null): Response {
  return Response.json({ items, nextCursor });
}

/**
 * Answer the switcher's three reads by their path: one branch and no pull
 * request, and the agent branches from `agents`, which takes the cursor.
 */
function answerReads(
  t: TestContext,
  agents: (cursor: string | null) => Response | Promise<Response>,
) {
  const mock: Middleware = {
    onRequest({ request }) {
      const url = new URL(request.url);
      const path = url.pathname;
      if (path.endsWith("/agent-branches"))
        return agents(url.searchParams.get("cursor"));
      if (path.endsWith("/branches")) return page([branchRow("main")]);
      if (path.endsWith("/pull-requests")) return page([]);
      return new Response(null, { status: 500 });
    },
  };
  api.use(mock);
  t.after(() => api.eject(mock));
}

/** The names of the Branches group's entries, in their order. */
function names(refs: Awaited<ReturnType<typeof readRefs>>): string[] {
  return refs.branches.map((entry) =>
    entry.kind === "agent" ? entry.branch.name : entry.row.title,
  );
}

test("the switcher reads every page of the agent branches", async (t) => {
  answerReads(t, (cursor) =>
    cursor === null
      ? page([agent("jo/porto-5678")], "next")
      : page([agent("jo/lisbon-1234")]),
  );
  const refs = await readRefs("project", discoveryLeave());
  assert.deepEqual(
    { names: names(refs), truncated: refs.truncated },
    { names: ["main", "jo/lisbon-1234", "jo/porto-5678"], truncated: false },
  );
});

test("agent branches past the cap make the switcher's read capped, and the read counts every row that it lists", async (t) => {
  let served = 0;
  answerReads(t, () => {
    served += 1;
    return page([agent("agent/" + String(served).padStart(2, "0"))], "more");
  });
  const refs = await readRefs("project", discoveryLeave());
  assert.deepEqual(
    {
      rows: refs.branches.length + refs.pullRequests.length,
      truncated: refs.truncated,
    },
    // The default branch and one agent branch from each page of the cap.
    { rows: 1 + referencePageLimit, truncated: true },
  );
});

test("a failed read of the agent branches lists the other branches as a project without agent branches does", async (t) => {
  answerReads(t, () =>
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
  const refs = await readRefs("project", discoveryLeave());
  assert.deepEqual(
    { names: names(refs), truncated: refs.truncated },
    { names: ["main"], truncated: false },
  );
});

test("where branch sandboxes are off, the switcher lists the branches while the agent branch read never answers, and starts none", async (t) => {
  // An agent read that starts wins the race below, and never answers.
  const started = Promise.withResolvers<string>();
  answerReads(t, () => {
    started.resolve("an agent read started");
    return new Promise<Response>(() => undefined);
  });
  const first = await Promise.race([
    readRefs("project", undefined).then(names),
    started.promise,
  ]);
  assert.deepEqual(first, ["main"]);
});
