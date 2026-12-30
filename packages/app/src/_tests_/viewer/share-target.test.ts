import assert from "node:assert/strict";
import { test } from "node:test";

import type { ViewerEntry } from "../../viewer/entry";
import { ownReference, shownRef } from "../../viewer/entry-parts";
import { builtCatalogue, shareTarget } from "../../viewer/share-target";
import { agentBranch } from "../data/agent-fixtures";

import { build, buildPullRequest } from "./build-fixtures";
import { publication } from "./fixtures";

const project = {
  workspaceSlug: "acme",
  slug: "web",
  visibility: "private",
} as const;
const sha = "72d6047e8b1c5a93f0d24e6b7a1c8f35e09d4b21";
const topic = { kind: "branch", name: "topic" } as const;
const pull = { kind: "pull-request", number: 4 } as const;

type Input = Parameters<typeof shareTarget>[0];

/** Share's address for `entry` at an address that names `address`. */
function target(
  entry: ViewerEntry,
  address: Input["address"] = {},
  build?: Input["build"],
) {
  return shareTarget({ entry, project, address, build });
}

test("Share names the reference alone, and its commit only at an address that names one", () => {
  const ready = publication({ branch: "topic", headSha: sha });
  const entry: ViewerEntry = { kind: "publication", publication: ready };
  assert.equal(target(entry, { ref: topic }), "/acme/web/branches/topic");
  assert.equal(
    target(entry, { ref: topic, commit: sha }),
    `/acme/web/branches/topic?commit=${sha}`,
  );
  // The address's own reference wins, so a pull request keeps its number.
  assert.equal(target(entry, { ref: pull }), "/acme/web/pull-requests/4");
  // A publication's own address stands for the commit of that publication.
  assert.equal(
    target(entry, { publicationId: ready.id }),
    `/acme/web/branches/topic?commit=${sha}`,
  );
});

test("Share names a view sandbox's reference, at its pinned commit when it has one", () => {
  const sandbox = { kind: "starting" } as const;
  assert.equal(
    target(
      { kind: "view-sandbox", reference: topic, commit: null, sandbox },
      { ref: topic },
    ),
    "/acme/web/branches/topic",
  );
  assert.equal(
    target(
      { kind: "view-sandbox", reference: pull, commit: sha, sandbox },
      { ref: pull, commit: sha },
    ),
    `/acme/web/pull-requests/4?commit=${sha}`,
  );
});

test("Share names an agent branch and a reference with nothing to show", () => {
  const branch = agentBranch({ name: "sydney" });
  assert.equal(
    target(
      { kind: "agent-branch", branch, stage: { kind: "live" } },
      { ref: { kind: "branch", name: "sydney" } },
    ),
    "/acme/web/branches/sydney",
  );
  const card = { kind: "unpublished", closed: undefined, fork: false } as const;
  assert.equal(
    target({ ...card, reference: topic }, { ref: topic, commit: sha }),
    `/acme/web/branches/topic?commit=${sha}`,
  );
});

test("Share names the project at a project address, whatever branch it shows", () => {
  const card = { kind: "unpublished", closed: undefined, fork: false } as const;
  const sandbox = { kind: "starting" } as const;
  const entries: [ViewerEntry, unknown][] = [
    [
      { kind: "publication", publication: publication(), reference: topic },
      topic,
    ],
    [{ kind: "build", buildId: "b1", route: false, reference: topic }, topic],
    [{ kind: "view-sandbox", reference: topic, commit: null, sandbox }, topic],
    [
      {
        kind: "agent-branch",
        branch: agentBranch({ name: "topic" }),
        stage: { kind: "live" },
      },
      topic,
    ],
    [{ ...card, reference: topic }, topic],
    [card, undefined],
  ];
  for (const [entry, reference] of entries) {
    assert.equal(target(entry), "/acme/web", entry.kind);
    // The chrome still names the branch that the project address shows.
    assert.deepEqual(shownRef(undefined, entry), reference, entry.kind);
  }
});

test("a build address shares its reference at its commit once it has published", () => {
  const entry: ViewerEntry = { kind: "build", buildId: "b1", route: true };
  assert.equal(target(entry), undefined);
  assert.equal(target(entry, {}, build()), undefined);
  assert.equal(
    target(entry, {}, build({ state: "published" })),
    "/acme/web/branches/topic?commit=" + build().headSha,
  );
  // A reference that shows its build shares the reference.
  assert.equal(
    target({ ...entry, route: false }, { ref: topic }),
    "/acme/web/branches/topic",
  );
});

test("an address that is still resolving or failed has nothing to share", () => {
  for (const entry of [
    { kind: "loading" },
    { kind: "missing" },
    { kind: "redirect", ref: topic, commit: sha },
  ] as const)
    assert.equal(target(entry), undefined, entry.kind);
});

test("Open catalogue opens a build's reference at the build's commit", () => {
  const pr = build({ state: "published", pullRequest: buildPullRequest });
  assert.equal(
    builtCatalogue(project, pr),
    `/acme/web/pull-requests/${buildPullRequest.number}?commit=${pr.headSha}`,
  );
});

test("only a reference's own address and a standalone address stand for a reference", () => {
  const cases: [string, Parameters<typeof ownReference>[0], unknown][] = [
    ["a reference's address", { ref: pull }, pull],
    ["a standalone address", {}, topic],
    ["one commit", { ref: topic, commit: sha }, undefined],
    ["a publication", { publicationId: "p1" }, undefined],
    ["a build", { buildId: "b1" }, undefined],
  ];
  for (const [name, address, expected] of cases)
    assert.deepEqual(ownReference(address, topic), expected, name);
});

test("a thread's address gives itself on a private project, and its branch on a public one", () => {
  const ready = publication({ branch: "topic", headSha: sha });
  const entry = { kind: "publication", publication: ready } as ViewerEntry;
  const loading: ViewerEntry = { kind: "loading" };
  const shared = (visibility: "private" | "public", shown = entry) =>
    shareTarget({
      entry: shown,
      project: { ...project, visibility },
      thread: "k3v9x2ab",
      address: { ref: topic },
    });
  assert.equal(shared("private"), "/acme/web/threads/k3v9x2ab");
  assert.equal(shared("public"), "/acme/web/branches/topic");
  assert.equal(shared("private", loading), undefined);
});
