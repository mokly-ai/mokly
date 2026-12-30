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
import type { RefRow } from "../../viewer/ref-row";
import { agentBranch, discoveryLeave } from "../data/agent-fixtures";

import { branchRow, pullRow, summary } from "./build-fixtures";

/*
 * The agent branches in the palette's branches, as
 * `viewer-chrome-agent.md` gives them: one row for each name, in the branch
 * list's order after the default branch, where an agent branch's row names
 * no state of its sandbox and opens the branch's own address.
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

/** The palette's row of one branch, as `readRefs` builds it. */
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
    rows.map((row) => [row.id, row.detail, row.status]),
    [
      ["branch:main", undefined, undefined],
      ["branch:aaa/new-9012", undefined, undefined],
      ["branch:alex/zeta", undefined, undefined],
      ["branch:jo/lisbon-1234", undefined, undefined],
      ["branch:jo/porto-5678", undefined, undefined],
      ["branch:topic", undefined, undefined],
    ],
  );
});

test("an agent branch's row names no state of its sandbox and opens the branch's address", () => {
  const cases: [string, Sandbox][] = [
    ["a starting sandbox", { state: "starting", step: null, link: null }],
    [
      "a starting sandbox whose serve is ready",
      { state: "starting", step: "starting-screens", link: ready },
    ],
    ["a running sandbox whose serve is ready", running],
    [
      "a running sandbox whose link is offline",
      { state: "running", step: null, link: { ...ready, online: false } },
    ],
    ["a paused sandbox", { state: "paused", step: null, link: null }],
    ["a lost sandbox", { state: "lost", step: null, link: null }],
  ];
  for (const [name, sandbox] of cases) {
    const [row] = agentRows(agent("jo/lisbon-1234", sandbox), place());
    assert.deepEqual(
      [row.detail, row.status, row.href],
      [undefined, undefined, branchPath(workspace, project, "jo/lisbon-1234")],
      name,
    );
  }
});

test("a branch's row says Current only at the branch's own address, and leads there from one commit or a build of the branch", () => {
  const name = "jo/lisbon-1234";
  const ref = { kind: "branch", name } as const;
  for (const entries of [
    branchEntries([], [agent(name)]),
    branchEntries([refRow(branchRow(name))], []),
  ]) {
    // One commit or a build of the branch is not the branch's own address.
    const [elsewhere] = branchRows(entries, place());
    assert.deepEqual(
      [elsewhere.current, elsewhere.mark, elsewhere.href],
      [undefined, undefined, branchPath(workspace, project, name)],
    );
    const [there] = branchRows(entries, place({ address: ref }));
    assert.deepEqual(
      [there.current, there.mark, there.href],
      [true, "Current", undefined],
    );
  }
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
 * Answer the palette's three reads by their path: one branch, the agent
 * branches from `agents` and the pull requests from `pulls`, which both take
 * the cursor. No `pulls` answers no pull request.
 */
function answerReads(
  t: TestContext,
  agents: (cursor: string | null) => Response | Promise<Response>,
  pulls: (cursor: string | null) => Response = () => page([]),
) {
  const mock: Middleware = {
    onRequest({ request }) {
      const url = new URL(request.url);
      const path = url.pathname;
      if (path.endsWith("/agent-branches"))
        return agents(url.searchParams.get("cursor"));
      if (path.endsWith("/branches")) return page([branchRow("main")]);
      if (path.endsWith("/pull-requests"))
        return pulls(url.searchParams.get("cursor"));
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

test("the command palette reads every page of the agent branches", async (t) => {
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

test("agent branches past the cap make the palette's read capped, and the read counts every row that it lists", async (t) => {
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

test("the command palette reads every page of the pull requests", async (t) => {
  answerReads(
    t,
    () => page([]),
    (cursor) =>
      cursor === "next"
        ? page([pullRow({ number: 7, title: "Later page" })])
        : page([pullRow({ number: 52, title: "First page" })], "next"),
  );
  const refs = await readRefs("project", discoveryLeave());
  assert.deepEqual(
    {
      titles: refs.pullRequests.map((row) => row.title),
      truncated: refs.truncated,
    },
    { titles: ["#52 First page", "#7 Later page"], truncated: false },
  );
});

test("pull requests past the cap alone make the palette's read capped", async (t) => {
  let served = 0;
  answerReads(
    t,
    () => page([]),
    () => {
      served += 1;
      const next = served > referencePageLimit ? null : "more";
      return page([pullRow({ number: served })], next);
    },
  );
  const refs = await readRefs("project", discoveryLeave());
  assert.deepEqual(
    { rows: refs.pullRequests.length, truncated: refs.truncated },
    { rows: referencePageLimit, truncated: true },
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

test("where branch sandboxes are off, the command palette lists the branches while the agent branch read never answers, and starts none", async (t) => {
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
