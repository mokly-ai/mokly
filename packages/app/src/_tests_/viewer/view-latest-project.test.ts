import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { referencePath } from "../../navigation/paths";

import { atProject, liveSandbox, sha } from "./project-address-fixture";

/*
 * An open project address follows the branch that the project would show now:
 * its default branch, `main`, or the branch with the newest ready publication
 * while `main` has none. The poll, the offer and the press on View latest
 * choose that branch as the first read does.
 */

test("the first publication of the default branch is offered over another branch, and View latest shows it", async (t) => {
  const page = await atProject(t, ["topic", sha("1")]);
  const main = page.publish("main", sha("2"));
  assert.deepEqual(await page.poll(), ["2222222", "ready"]);
  await page.press();
  page.shows(main);
});

test("a newer publication of the shown branch is not offered once the default branch has one", async (t) => {
  const page = await atProject(t, ["topic", sha("1")]);
  const main = page.publish("main", sha("2"));
  page.publish("topic", sha("3"));
  assert.deepEqual(await page.poll(), ["2222222", "ready"]);
  await page.press();
  page.shows(main);
});

test("while the default branch has nothing ready, the newest publication of any branch is offered", async (t) => {
  const page = await atProject(t, ["topic", sha("1")]);
  const newer = page.publish("topic", sha("2"));
  assert.deepEqual(await page.poll(), ["2222222", "ready"]);
  await page.press();
  page.shows(newer);

  const other = page.publish("alpha", sha("3"));
  assert.deepEqual(await page.poll(), ["3333333", "ready"]);
  // The scan that found this publication read it, so no read asks for it again.
  assert.ok(!page.reads.includes("publications/{publicationId}"));
  await page.press();
  page.shows(other);
});

test("while the default branch's head has nothing ready, its ready target is offered over another branch, from one page of branches", async (t) => {
  const page = await atProject(t, ["topic", sha("1")]);
  const main = page.publish("main", sha("2"));
  page.heads.set("main", sha("3"));
  assert.deepEqual(await page.poll(), ["2222222", "ready"]);
  assert.equal(
    page.reads.filter((read) => read.startsWith("branches")).length,
    1,
  );
  await page.press();
  page.shows(main);
});

test("the shown commit on the default branch is offered, and the default branch's next commit opens on that branch", async (t) => {
  const page = await atProject(t, ["topic", sha("1")]);
  const main = page.publish("main", sha("1"));
  assert.deepEqual(await page.poll(), ["1111111", "ready"]);
  await page.press();
  page.shows(main);
  assert.equal(await page.poll(), undefined);

  // The head has a publication from another branch, so only the commit's own
  // address shows it on `main`.
  page.publish("alpha", sha("2"));
  page.heads.set("main", sha("2"));
  assert.deepEqual(await page.poll(), ["2222222", "ready"]);
  await page.press();
  assert.deepEqual(page.followed, [
    referencePath("acme", "web", { kind: "branch", name: "main" }, sha("2")),
  ]);
});

test("the default branch is offered when its ready target is the shown publication itself", async (t) => {
  const page = await atProject(t, ["topic", sha("1")]);
  page.heads.set("main", sha("1"));
  page.targets.set("main", page.shown.id);
  assert.deepEqual(await page.poll(), ["1111111", "ready"]);
  await page.press();
  page.shows(page.shown, "main");
});

for (const [name, sandbox] of [
  ["live screens", liveSandbox],
  ["stored screens", { state: "paused", step: null, link: null }],
] as const)
  test(`over the ${name} of an agent branch, the first publication of the default branch is offered, and View latest shows it`, async (t) => {
    const page = await atProject(t, ["topic", sha("1")], { topic: sandbox });
    assert.equal(page.entry().kind, "agent-branch");
    assert.equal(await page.poll(), undefined);

    page.publish("topic", sha("2"));
    const main = page.publish("main", sha("3"));
    assert.deepEqual(await page.poll(), ["3333333", "ready"]);
    await page.press();
    page.shows(main);
  });

test("while the project shows an agent branch, that branch alone offers its own commits", async (t) => {
  const paused = { state: "paused", step: null, link: null } as const;
  const page = await atProject(t, ["topic", sha("1")], { topic: paused });
  const next = page.publish("topic", sha("2"));
  assert.deepEqual(await page.poll(), [undefined, "ready"]);
  await page.press();
  const entry = page.entry();
  assert.equal(entry.kind, "agent-branch");
  assert.deepEqual(entry.stage, { kind: "publication", publication: next });
  assert.equal(page.offered(), undefined);
});
