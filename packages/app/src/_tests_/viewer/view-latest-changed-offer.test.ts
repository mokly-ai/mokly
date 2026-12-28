import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { atProject, liveSandbox, sha } from "./project-address-fixture";

/*
 * A press on View latest at a project address reads the project again. It
 * opens what the button offered, or it keeps the screens and offers what the
 * project shows now.
 */

for (const [name, agents] of [
  ["a branch", {}],
  ["an agent branch", { topic: liveSandbox }],
] as const)
  test(`over ${name}, a press keeps the screens when the project chose another branch after the offer, and offers that branch`, async (t) => {
    const page = await atProject(t, ["topic", sha("1")], agents);
    page.publish("alpha", sha("2"));
    assert.deepEqual(await page.poll(), ["2222222", "ready"]);

    const before = page.entry();
    const main = page.publish("main", sha("3"));
    await page.press();
    assert.deepEqual(page.entry(), before);
    assert.deepEqual(page.offered(), ["3333333", "ready"]);
    await page.press();
    page.shows(main);
  });

test("a press keeps the screens when the offered branch published once more, and offers the newer commit", async (t) => {
  const page = await atProject(t, ["topic", sha("1")]);
  page.publish("topic", sha("2"));
  assert.deepEqual(await page.poll(), ["2222222", "ready"]);

  const newest = page.publish("topic", sha("3"));
  await page.press();
  page.stays(page.shown);
  assert.deepEqual(page.offered(), ["3333333", "ready"]);
  await page.press();
  page.shows(newest);
});

test("a press keeps the screens when the project chose another branch at the offered commit", async (t) => {
  const page = await atProject(t, ["topic", sha("1")]);
  page.publish("alpha", sha("2"));
  assert.deepEqual(await page.poll(), ["2222222", "ready"]);

  const main = page.publish("main", sha("2"));
  await page.press();
  page.stays(page.shown);
  assert.deepEqual(page.offered(), ["2222222", "ready"]);
  await page.press();
  page.shows(main);
});

test("a press opens the offered branch on its live screens, which have no commit", async (t) => {
  const page = await atProject(t, ["topic", sha("1")], { alpha: liveSandbox });
  page.publish("alpha", sha("2"));
  assert.deepEqual(await page.poll(), ["2222222", "ready"]);
  await page.press();
  const entry = page.entry();
  assert.equal(entry.kind, "agent-branch");
  assert.deepEqual([entry.branch.name, entry.stage.kind], ["alpha", "live"]);
  assert.equal(page.offered(), undefined);
});

for (const [name, agents, commit] of [
  ["a branch", {}, "2"],
  ["a branch at its shown commit", {}, "1"],
  ["an agent branch", { topic: liveSandbox }, "2"],
] as const)
  test(`over ${name}, a press whose read fails keeps the screens and the offer`, async (t) => {
    const page = await atProject(t, ["topic", sha("1")], agents);
    const main = page.publish("main", sha(commit));
    const offer = [commit.repeat(7), "ready"];
    assert.deepEqual(await page.poll(), offer);

    const before = page.entry();
    page.state.failing = true;
    await page.press();
    assert.deepEqual(page.entry(), before);
    assert.deepEqual(page.offered(), offer);

    page.state.failing = false;
    await page.press();
    page.shows(main);
  });

for (const [name, agents] of [
  ["a branch", {}],
  ["an agent branch", { topic: liveSandbox }],
] as const)
  test(`over ${name}, another screen cancels a press whose read still runs`, async (t) => {
    const page = await atProject(t, ["topic", sha("1")], agents);
    page.publish("main", sha("2"));
    assert.deepEqual(await page.poll(), ["2222222", "ready"]);

    const before = page.entry();
    const release = page.hold();
    await page.press();
    assert.deepEqual(page.offered(), ["2222222", "waiting"]);
    await page.openScreen("product");
    assert.deepEqual(page.offered(), ["2222222", "ready"]);
    await release();
    assert.deepEqual(page.entry(), before);
    assert.deepEqual(page.offered(), ["2222222", "ready"]);
  });

test("the late answer of a cancelled press does not stop the next press", async (t) => {
  const page = await atProject(t, ["topic", sha("1")]);
  page.publish("alpha", sha("2"));
  await page.poll();
  const first = page.hold();
  await page.press();
  await page.openScreen("product");

  page.state.held = undefined;
  const main = page.publish("main", sha("3"));
  assert.deepEqual(await page.poll(), ["3333333", "ready"]);
  const second = page.hold();
  await page.press();
  await first();
  await second();
  page.shows(main);
});

const paused = { state: "paused", step: null, link: null } as const;

for (const [name, agents] of [
  ["a branch", {}],
  ["another agent branch", { main: paused }],
] as const)
  test(`another screen before the screens of ${name} install brings back the agent branch as it was at the press`, async (t) => {
    const page = await atProject(t, ["topic", sha("1")], {
      ...agents,
      topic: paused,
    });
    const first = page.entry();
    const topic = page.agentRows.find(({ name }) => name === "topic");
    assert.ok(topic);
    topic.sandbox = liveSandbox;
    page.publish("main", sha("2"));
    assert.deepEqual(await page.poll(), ["2222222", "ready"]);
    const before = page.entry();
    assert.notDeepEqual(before, first);

    page.state.installs = false;
    await page.press();
    assert.deepEqual(await page.poll(), ["2222222", "waiting"]);
    await page.openScreen("product");
    assert.deepEqual(page.entry(), before);
    assert.deepEqual(page.offered(), ["2222222", "ready"]);
  });

test("at a branch address, View latest is the agent's own while the catalogue still shows the branch without its agent", async (t) => {
  const ref = { kind: "branch", name: "topic" } as const;
  const page = await atProject(
    t,
    ["topic", sha("1")],
    { topic: paused },
    { ref },
  );
  page.state.before = {
    kind: "publication",
    publication: page.shown,
    reference: ref,
  };
  const newer = page.publish("topic", sha("2"));
  // The first poll draws the catalogue, and the second one asks for it.
  await page.poll();
  assert.equal((await page.poll())?.[1], "ready");
  await page.press();
  const entry = page.entry();
  assert.equal(entry.kind, "agent-branch");
  assert.deepEqual(entry.stage, { kind: "publication", publication: newer });
});
