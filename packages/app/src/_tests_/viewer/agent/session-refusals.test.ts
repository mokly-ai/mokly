import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import { act, fireEvent, screen } from "@testing-library/react";

import type { ApiReason } from "../../../api/reasons";
import { sendRefusal } from "../../../viewer/agent/refusals";
import { agentView } from "../../../viewer/agent/state";
import {
  agentBranch,
  agentMessage,
  agentSession,
} from "../../data/agent-fixtures";

import { reader } from "./failed-turn-fixture";
import { madeBranch } from "./made-branch-fixture";
import { agentTab, created, hour } from "./old-files-fixture";
import { drawOwnSession, heldApi, reduceMotion, refused } from "./own-session";

/*
 * Each session of the Agent tab shows why Mokly did not take its last
 * message, until its next send. `a` sends at once, and the message of `b`
 * waits for its day-old file.
 */
const pressDoubles = new URL("../../press-doubles.ts", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "expo-router")
      return { url: pressDoubles, shortCircuit: true };
    if (specifier.startsWith("@mokly/ui/"))
      return next(specifier, {
        ...context,
        conditions: [...context.conditions, "import"],
      });
    return next(specifier, context);
  },
});

const sessions = ["a", "b"].map((id) => agentSession({ id, starter: reader }));
const [a, b] = sessions.map((session) => ({
  kind: "session" as const,
  session,
}));
assert.ok(a && b);

/** The tab with a message in each session. */
async function twoSessions(t: TestContext) {
  const page = agentTab(t);
  await page.write(a!, "Wider");
  await page.write(b!, "Look", "old");
  page.clocks(24 * hour);
  return {
    ...page,
    /** What stands under the log of each listed session: a notice or a cause. */
    shown(listed = sessions) {
      const { refusals } = page.tab.current;
      return listed.map(({ id }) => {
        const view = agentView({
          access: {
            kind: "can-start",
            owner: true,
            signInRequired: false,
            spent: null,
          },
          follow: {
            branchId: "made-branch",
            branch: { status: "ready", value: agentBranch() },
            sessions: { status: "ready", value: listed },
          },
          shown: madeBranch,
          readerId: reader.id,
          choice: { selected: id, draft: false },
          refusals,
        });
        assert.ok(view.kind === "agent-branch");
        if (view.foot.kind !== "composer") return view.foot.kind;
        const error = refusals[id];
        return error && !sendRefusal(error)
          ? error.reason
          : view.foot.limit?.kind;
      });
    },
    /** Send from `a`, which Mokly answers. */
    async sendA(answer: Response) {
      await page.send(a!);
      await page.answer(answer);
    },
    /** Send from `b`, whose file uploads again before Mokly answers. */
    async sendB(answer: Response) {
      const upload = page.uploads.length;
      await page.send(b!);
      await page.accept(upload, "new");
      await page.answer(answer);
    },
  };
}

const taken = () => created(agentMessage(2));

for (const [first, second] of [
  ["unavailable", "permission-denied"],
  ["agent-login-required", "unavailable"],
  ["unavailable", "agent-login-required"],
  ["agent-sandbox-limit", "agent-login-required"],
] as const satisfies readonly (readonly [ApiReason, ApiReason])[]) {
  const names: Partial<Record<ApiReason, string>> = {
    "agent-login-required": "no-login",
    "agent-sandbox-limit": "limit",
  };
  const shows = [names[first] ?? first, names[second] ?? second];

  test(`each session shows its own refusal after ${first} for a message and ${second} for the one that waited beside it`, async (t) => {
    const page = await twoSessions(t);
    await page.send(b!);
    await page.send(a!);
    await page.accept(1, "new");
    await page.answer(refused(first));
    assert.deepEqual(page.shown(), [shows[0], undefined]);
    await page.answer(refused(second));
    assert.deepEqual(page.shown(), shows);
    assert.deepEqual(
      [page.tab.current.text(a!), page.tab.current.text(b!)],
      ["Wider", "Look"],
    );
  });

  test(`each session shows its own refusal after ${second} for a message that waited and ${first} for a later one`, async (t) => {
    const page = await twoSessions(t);
    await page.sendB(refused(second));
    await page.sendA(refused(first));
    assert.deepEqual(page.shown(), shows);
  });
}

test("a refusal goes at the start of the next send of its own session, and a send of another session leaves it", async (t) => {
  const page = await twoSessions(t);
  await page.sendA(refused("unavailable"));
  await page.send(b!);
  assert.deepEqual(page.shown(), ["unavailable", undefined], "b waits");
  await page.accept(1, "new");
  await page.answer(refused("permission-denied"));
  await page.send(a!);
  assert.deepEqual(page.shown(), [undefined, "permission-denied"], "a sends");
  await page.answer(taken());
  assert.deepEqual(page.shown(), [undefined, "permission-denied"], "a went");
  await page.send(b!);
  assert.deepEqual(page.shown(), [undefined, undefined], "b sends");
});

test("a refused retry shows its cause while the message that waited beside it in the same session goes", async (t) => {
  const page = await twoSessions(t);
  act(() => page.tab.current.sendAgain(b!.session, [{ body: "One" }]));
  await page.send(b!);
  await page.accept(1, "new");
  await page.answer(refused("unavailable"));
  assert.equal(page.requests.length, 2);
  assert.deepEqual(page.shown(), [undefined, "unavailable"]);
  await page.answer(taken());
  assert.deepEqual(page.shown(), [undefined, "unavailable"]);
});

test("a session that leaves the row takes its refusal with it, and shows it when the row holds it again", async (t) => {
  const page = await twoSessions(t);
  await page.sendA(refused("agent-sandbox-limit"));
  await page.sendB(refused("unavailable"));
  assert.deepEqual(page.shown(sessions.slice(1)), ["unavailable"]);
  assert.deepEqual(page.shown(sessions.slice(0, 1)), ["limit"]);
  assert.deepEqual(page.shown(), ["limit", "unavailable"]);
});

test("the close of the settings ends the login notice of every session and no other refusal", async (t) => {
  const page = await twoSessions(t);
  await page.sendA(refused("agent-login-required"));
  await page.sendB(refused("agent-login-required"));
  assert.deepEqual(page.shown(), ["no-login", "no-login"]);
  act(() => page.tab.current.forgetNoLogin());
  assert.deepEqual(page.shown(), [undefined, undefined]);
  await page.sendB(refused("unavailable"));
  await page.sendA(refused("agent-login-required"));
  act(() => page.tab.current.forgetNoLogin());
  assert.deepEqual(page.shown(), [undefined, "unavailable"]);
});

for (const [reason, notice] of [
  ["agent-login-required", "no-login"],
  ["agent-sandbox-limit", "limit"],
] as const) {
  test(`the ${notice} notice of a session ends once Mokly takes a message of another session, and not at its refusal`, async (t) => {
    const page = await twoSessions(t);
    await page.sendB(refused(reason));
    await page.sendA(refused("unavailable"));
    assert.deepEqual(page.shown(), ["unavailable", notice]);
    await page.sendA(taken());
    assert.deepEqual(page.shown(), [undefined, undefined]);
  });

  test(`the ${notice} notice of a session stays when Mokly takes a message that waited beside it`, async (t) => {
    const page = await twoSessions(t);
    await page.send(b!);
    await page.sendA(refused(reason));
    await page.accept(1, "new");
    await page.answer(taken());
    assert.deepEqual(page.shown(), [notice, undefined]);
  });

  test(`the ${notice} notice that stood at the press of Send ends once Mokly takes the message, also after a wait for its files`, async (t) => {
    const page = await twoSessions(t);
    await page.sendA(refused(reason));
    await page.sendB(taken());
    assert.deepEqual(page.shown(), [undefined, undefined]);
  });

  test(`the ${notice} notice ends with the first message of a failed turn that Mokly takes, also when it refuses the second`, async (t) => {
    const page = await twoSessions(t);
    await page.sendA(refused(reason));
    act(() =>
      page.tab.current.sendAgain(b!.session, [
        { body: "One" },
        { body: "Two" },
      ]),
    );
    await page.answer(taken());
    assert.deepEqual(page.shown(), [undefined, undefined]);
    await page.answer(refused("unavailable"));
    assert.deepEqual(page.shown(), [undefined, "unavailable"]);
  });
}

test("a refusal that comes after the reader left the branch shows neither there nor after a return", async (t) => {
  const page = await twoSessions(t);
  await page.send(a!);
  await page.showBranch("jo/two");
  await page.showBranch("jo/one");
  await page.answer(refused("unavailable"));
  assert.deepEqual(page.shown(), [undefined, undefined]);
  await page.write(a!, "Wider");
  await page.sendA(refused("unavailable"));
  assert.deepEqual(page.shown(), ["unavailable", undefined]);
  await page.showBranch("jo/two");
  assert.deepEqual(page.shown(), [undefined, undefined]);
});

test("the composer of each session shows its own cause as the reader moves between their tabs", async (t) => {
  reduceMotion(t);
  const held = heldApi(t);
  const footer = agentSession({
    id: "footer",
    title: "Footer",
    starter: reader,
  });
  await drawOwnSession("idle", [], [footer]);
  const causes: Record<string, string | null | undefined> = {};
  const show = (title: string) =>
    act(async () => {
      fireEvent.click(screen.getByRole("button", { name: title }));
    });
  const cause = () => screen.queryByRole("alert")?.textContent;
  for (const [title, reason] of [
    ["Hero", "unavailable"],
    ["Footer", "permission-denied"],
  ] as const) {
    await show(title);
    assert.equal(cause(), undefined, title);
    fireEvent.change(screen.getByRole("textbox", { name: "Message Claude" }), {
      target: { value: title },
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId("agent-send"));
      await setImmediate();
      held.answer(refused(reason));
      await setImmediate();
      await setImmediate();
    });
    causes[title] = cause();
  }
  assert.ok(causes["Hero"] && causes["Footer"]);
  assert.notEqual(causes["Hero"], causes["Footer"]);
  for (const title of ["Hero", "Footer"]) {
    await show(title);
    assert.equal(cause(), causes[title], title);
  }
});
