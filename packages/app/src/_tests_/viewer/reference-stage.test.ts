import assert from "node:assert/strict";
import { test } from "node:test";

import { referenceStage } from "../../viewer/reference-stage";

import { attempt, branchRow, pullRow, summary } from "./build-fixtures";

/** Both plans: one that lets the project publish and one that refuses. */
const plans = [true, false] as const;

/** The card a reference shows when it names nothing but the plan's choice. */
const plainCard = { kind: "card", closed: undefined, fork: false } as const;

test("a queued or running build shows to a reader with no view sandbox", () => {
  for (const state of ["queued", "running"] as const) {
    const newestBuild = summary({ state });
    assert.deepEqual(
      referenceStage(
        branchRow("topic", {
          newestBuild,
          newestPublication: attempt({ state: "failed" }),
        }),
        true,
        false,
      ),
      { kind: "build", buildId: newestBuild.id },
    );
    // A closed pull request is named first, for every plan.
    for (const closing of ["closed", "merged"] as const)
      for (const publishingAllowed of plans)
        assert.deepEqual(
          referenceStage(
            pullRow({ state: closing, newestBuild }),
            publishingAllowed,
            false,
          ),
          { kind: "card", closed: closing, fork: false },
        );
  }
});

test("a member sees the view sandbox over a build or a failed publication", () => {
  for (const row of [
    branchRow("topic", { newestBuild: summary({ state: "running" }) }),
    branchRow("topic", { newestBuild: summary({ state: "failed" }) }),
    branchRow("topic", { newestPublication: attempt({ state: "failed" }) }),
    branchRow("topic"),
    pullRow(),
  ])
    assert.deepEqual(referenceStage(row, true, true), {
      kind: "view-sandbox",
    });
  // The closed, fork and plan cards come first, and a reference with no row
  // has no view sandbox.
  assert.equal(
    referenceStage(pullRow({ fork: true }), true, true).kind,
    "card",
  );
  assert.equal(
    referenceStage(pullRow({ state: "closed" }), true, true).kind,
    "card",
  );
  assert.equal(referenceStage(branchRow("topic"), false, true).kind, "card");
  assert.equal(referenceStage(undefined, true, true).kind, "card");
});

test("a closed or merged pull request is named for every plan", () => {
  const failedBuild = summary({
    state: "failed",
    createdAt: "2026-09-15T15:00:00Z",
  });
  for (const publishingAllowed of plans)
    for (const state of ["closed", "merged"] as const) {
      // Its failed build and failed publication give way: it gets no new
      // build, so neither is a way on.
      assert.deepEqual(
        referenceStage(
          pullRow({
            state,
            newestBuild: failedBuild,
            newestPublication: attempt({
              state: "failed",
              publishedAt: "2026-09-15T14:00:00Z",
            }),
          }),
          publishingAllowed,
          false,
        ),
        { kind: "card", closed: state, fork: false },
      );
      // A closed pull request from a fork is named by how it closed first.
      assert.deepEqual(
        referenceStage(
          pullRow({ state, fork: true }),
          publishingAllowed,
          false,
        ),
        { kind: "card", closed: state, fork: true },
      );
    }
});

test("an open pull request from a fork is named for every plan", () => {
  for (const publishingAllowed of plans)
    assert.deepEqual(
      referenceStage(
        pullRow({
          fork: true,
          newestPublication: attempt({ state: "failed" }),
        }),
        publishingAllowed,
        false,
      ),
      { kind: "card", closed: undefined, fork: true },
    );
});

test("while the plan refuses publishing, its card stands for the rest", () => {
  const failedBuild = summary({ state: "failed" });
  for (const row of [
    branchRow("topic", { newestBuild: failedBuild }),
    branchRow("topic", { newestPublication: attempt({ state: "failed" }) }),
    pullRow({ newestBuild: failedBuild }),
    pullRow(),
  ])
    assert.deepEqual(referenceStage(row, false, true), plainCard);
});

test("a failed build shows only when it is newer than the newest attempt", () => {
  const failed = summary({
    state: "failed",
    createdAt: "2026-09-15T15:00:00Z",
  });
  const row = (publishedAt: string, state: "ready" | "failed") =>
    branchRow("topic", {
      newestBuild: failed,
      newestPublication: attempt({ state, publishedAt }),
    });
  assert.deepEqual(
    referenceStage(row("2026-09-15T14:00:00Z", "ready"), true, false),
    {
      kind: "build",
      buildId: failed.id,
    },
  );
  assert.deepEqual(
    referenceStage(branchRow("topic", { newestBuild: failed }), true, false),
    { kind: "build", buildId: failed.id },
  );
  assert.deepEqual(
    referenceStage(row("2026-09-15T16:00:00Z", "failed"), true, false),
    { kind: "failed-publication", publicationId: attempt().id },
  );
});

test("a superseded, cancelled or published build does not hold the stage", () => {
  for (const state of ["superseded", "cancelled", "published"] as const) {
    assert.deepEqual(
      referenceStage(
        branchRow("topic", { newestBuild: summary({ state }) }),
        true,
        false,
      ),
      plainCard,
    );
    assert.equal(
      referenceStage(
        branchRow("topic", {
          newestBuild: summary({ state }),
          newestPublication: attempt({ state: "failed" }),
        }),
        true,
        false,
      ).kind,
      "failed-publication",
    );
  }
  assert.deepEqual(
    referenceStage(
      branchRow("topic", {
        newestPublication: attempt({ state: "uploading" }),
      }),
      true,
      false,
    ),
    plainCard,
  );
});

test("a reference with no row gets the card", () => {
  for (const publishingAllowed of plans)
    assert.deepEqual(
      referenceStage(undefined, publishingAllowed, false),
      plainCard,
    );
});
