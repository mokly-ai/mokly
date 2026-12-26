import assert from "node:assert/strict";
import { test } from "node:test";

import { resolveEntry } from "../../viewer/entry";

import { branchRow } from "./build-fixtures";
import { noRouteList, reads } from "./entry-resolution-fixture";
import { branch, publication } from "./fixtures";

const address = {
  projectId: "project",
  publishingAllowed: true,
  viewSandbox: false,
};

test("standalone entry opens the default branch's newest ready publication", async () => {
  const { double } = reads({
    branches: [branch("main", "p9"), branch("alpha", "p2")],
  });
  const own = publication({ id: "p9", branch: "main" });
  double.getPublication = async (_projectId, id) =>
    id === "p9" ? own : publication({ id, branch: "alpha" });
  const entry = await resolveEntry(address, double, noRouteList, undefined);
  assert.deepEqual(entry, {
    kind: "publication",
    publication: own,
    reference: { kind: "branch", name: "main" },
  });
});

test("a historical open does not move the project fallback while it builds or after it publishes", async () => {
  const at = (hour: string) => `2026-12-25T${hour}:00:00Z`;
  const older = publication({
    id: "older",
    branch: "alpha",
    publishedAt: at("01"),
  });
  const newer = publication({
    id: "newer",
    branch: "beta",
    publishedAt: at("02"),
  });
  const historical = publication({
    id: "historical",
    branch: "alpha",
    publishedAt: at("04"),
  });
  for (const phase of ["queued", "published"]) {
    const { double } = reads({
      branches: [
        branchRow("main"),
        branchRow("alpha", {
          latestPublicationId: older.id,
          updatedAt: at(phase === "queued" ? "03" : "04"),
        }),
        branchRow("beta", {
          latestPublicationId: newer.id,
          updatedAt: at("02"),
        }),
      ],
    });
    const pages: (string | undefined)[] = [];
    double.listPublications = async (_projectId, cursor) => {
      pages.push(cursor);
      return cursor || phase === "queued"
        ? { items: [newer, older], nextCursor: null }
        : { items: [historical], nextCursor: "after-historical" };
    };

    const entry = await resolveEntry(address, double, noRouteList, undefined);
    assert.deepEqual(
      entry,
      {
        kind: "publication",
        publication: newer,
        reference: { kind: "branch", name: "beta" },
      },
      phase,
    );
    assert.deepEqual(
      pages,
      phase === "queued" ? [undefined] : [undefined, "after-historical"],
    );
  }
});

test("a shared ready target uses the first of its branches in list order", async () => {
  const ready = publication({ id: "p7", branch: "zeta" });
  const { double } = reads({
    branches: [
      branch("main", null),
      branch("alpha", "p7", "2026-09-10T00:00:00Z"),
      branch("zeta", "p7", "2026-09-17T00:00:00Z"),
    ],
  });
  double.listPublications = async () => ({ items: [ready], nextCursor: null });
  const entry = await resolveEntry(address, double, noRouteList, undefined);
  assert.deepEqual(entry, {
    kind: "publication",
    publication: ready,
    reference: { kind: "branch", name: "alpha" },
  });
});

test("without a ready target a project keeps its default branch, if it has one", async () => {
  for (const branches of [[branch("main", null)], []]) {
    const { double } = reads({ branches });
    const entry = await resolveEntry(address, double, noRouteList, undefined);
    assert.deepEqual(entry, {
      kind: "unpublished",
      reference: branches.length ? { kind: "branch", name: "main" } : undefined,
      closed: undefined,
      fork: false,
    });
  }
});
