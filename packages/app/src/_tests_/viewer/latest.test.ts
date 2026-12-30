import assert from "node:assert/strict";
import { test } from "node:test";

import type { Middleware } from "openapi-fetch";

import { api } from "../../api/client";
import type { paths } from "../../api/generated/schema";
import type { Branch, Publication, PullRequest } from "../../api/types";
import type { Page, PublicationRef } from "../../data/publications";
import { readNewestCommit } from "../../viewer/newest-commit";
import type { LatestReads } from "../../viewer/newest-commit";

import { attempt, branchRow, pullRow, summary } from "./build-fixtures";
import { publication } from "./fixtures";

/** API operations answered by the poll's read double. */
const operations = {
  branch: "/v1/projects/{projectId}/branches",
  "pull-request": "/v1/projects/{projectId}/pull-requests",
} as const satisfies Record<string, keyof paths>;

function pageResponse<T>(page: Page<T>): Response {
  return new Response(JSON.stringify(page), {
    headers: { "content-type": "application/json" },
  });
}

const shown = "76d15b689ce73bad1e39aa6323368134c7785b1e";
const head = "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678";
const main: PublicationRef = { kind: "branch", name: "main" };

/** Reads that answer `row`, a ready publication of each commit in `ready`. */
function reads(
  row: Branch | PullRequest | undefined,
  ready: readonly string[] = [],
  stored: readonly Publication[] = [],
): LatestReads {
  return {
    readReferenceRow: () => Promise.resolve(row),
    readyPublicationAt: (_project, commit) =>
      Promise.resolve(
        ready.includes(commit)
          ? publication({ id: "at-" + commit, headSha: commit })
          : undefined,
      ),
    getPublication: (_project, id) => {
      const found = stored.find((publication) => publication.id === id);
      return found
        ? Promise.resolve(found)
        : Promise.reject(new Error("unread publication " + id));
    },
  };
}

test("the newest commit is the observed head and needs preparation without its own publication", async () => {
  const at = (over: Partial<Branch>) =>
    branchRow("main", { headSha: head, ...over });
  const cases: [string, LatestReads, unknown][] = [
    ["the shown head", reads(branchRow("main", { headSha: shown })), undefined],
    [
      "a published head",
      reads(at({}), [head]),
      { sha: head, readiness: "ready", atAlias: false },
    ],
    [
      "a queued build of the head",
      reads(at({ newestBuild: summary({ headSha: head, state: "queued" }) })),
      { sha: head, readiness: "prepare" },
    ],
    [
      "a failed build of the head",
      reads(at({ newestBuild: summary({ headSha: head, state: "failed" }) })),
      { sha: head, readiness: "prepare" },
    ],
    [
      "a running build of an older commit",
      reads(at({ newestBuild: summary({ headSha: shown, state: "running" }) })),
      { sha: head, readiness: "prepare" },
    ],
    [
      "a closed pull request",
      reads(pullRow({ headSha: head, state: "closed" })),
      { sha: head, readiness: "prepare" },
    ],
    [
      "a pull request from a fork",
      reads(pullRow({ headSha: head, fork: true })),
      { sha: head, readiness: "prepare" },
    ],
    ["no row", reads(undefined), undefined],
  ];
  for (const [name, double, expected] of cases)
    assert.deepEqual(
      await readNewestCommit("project", main, shown, double),
      expected,
      name,
    );
});

test("without an observed head, the newest commit is the commit of the ready target", async () => {
  const target = publication({ id: "p2", headSha: head });
  const cases: [string, LatestReads, unknown][] = [
    [
      "a ready target that is the newest attempt",
      reads(
        branchRow("main", {
          latestPublicationId: "p2",
          newestPublication: attempt({ id: "p2", headSha: head }),
        }),
      ),
      { sha: head, readiness: "ready", atAlias: true },
    ],
    [
      "a ready target behind newer failed attempts",
      reads(
        branchRow("main", {
          latestPublicationId: "p2",
          newestPublication: attempt({ id: "p3", state: "failed" }),
        }),
        [],
        [target],
      ),
      { sha: head, readiness: "ready", atAlias: true },
    ],
    [
      "a ready target of the shown commit",
      reads(
        branchRow("main", { latestPublicationId: "p1" }),
        [],
        [publication({ id: "p1", headSha: shown })],
      ),
      undefined,
    ],
    ["no ready target", reads(branchRow("main")), undefined],
  ];
  for (const [name, double, expected] of cases)
    assert.deepEqual(
      await readNewestCommit("project", main, shown, double),
      expected,
      name,
    );
});

test("the poll follows reference pages and stops at the matching row", async () => {
  const refs: PublicationRef[] = [
    { kind: "branch", name: "topic" },
    { kind: "pull-request", number: 14 },
  ];
  for (const ref of refs) {
    const rows: (Branch | PullRequest)[] =
      ref.kind === "branch"
        ? [branchRow("other"), branchRow("topic", { headSha: head })]
        : [pullRow({ number: 9 }), pullRow({ headSha: head })];
    const requested: {
      operation: string;
      projectId: unknown;
      cursor: unknown;
    }[] = [];
    let unavailable = false;
    const interceptor: Middleware = {
      onRequest({ schemaPath, params }) {
        if (unavailable) throw new Error("offline");
        if (schemaPath === "/v1/projects/{projectId}/publications")
          return pageResponse({
            items: [publication({ id: "p2", headSha: head })],
            nextCursor: null,
          });
        requested.push({
          operation: schemaPath,
          projectId: params.path?.projectId,
          cursor: params.query?.cursor,
        });
        const first = params.query?.cursor === undefined;
        return pageResponse({
          items: [rows[first ? 0 : 1]],
          nextCursor: first ? "target-page" : "unneeded-page",
        });
      },
    };
    api.use(interceptor);
    try {
      assert.deepEqual(
        await readNewestCommit("scoped-project", ref, shown),
        { sha: head, readiness: "ready", atAlias: false },
        ref.kind,
      );
      assert.deepEqual(requested, [
        {
          operation: operations[ref.kind],
          projectId: "scoped-project",
          cursor: undefined,
        },
        {
          operation: operations[ref.kind],
          projectId: "scoped-project",
          cursor: "target-page",
        },
      ]);
      unavailable = true;
      await assert.rejects(readNewestCommit("scoped-project", ref, shown), {
        name: "ApiError",
        code: "unavailable",
        reason: "unavailable",
        status: 0,
      });
    } finally {
      api.eject(interceptor);
    }
  }
});
