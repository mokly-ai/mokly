import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import {
  act,
  cleanup,
  fireEvent,
  renderHook,
  screen,
} from "@testing-library/react";

import type { ModelChoice } from "../../../viewer/agent/model";
import type { FootPlace } from "../../../viewer/agent/state";
import { useAgentTab } from "../../../viewer/agent/use-agent-tab";
import { agentSession } from "../../data/agent-fixtures";

import { opusHigh, readModels } from "./model-fixture";
import {
  accepted,
  bodies,
  busy,
  drawOwnSession,
  fieldText,
  heldApi,
  reduceMotion,
} from "./own-session";

/*
 * A send owns the text and the choice that it carries: Send and Enter take
 * them out of the place's composer, so a model pick while the send waits
 * moves none of that text, and the answer clears only what the send carried.
 * A refusal puts the text back in front of newer text, with its choice. The
 * tab's own state runs through the real `useWrite` and API client, whose
 * requests wait until the test answers them. Expo Router resolves to the
 * press doubles, and `@mokly/ui`, which exports only its ES modules, to them.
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

const draft = { kind: "draft" } as const;
const session: FootPlace = {
  kind: "session",
  session: agentSession({ id: "own", agent: "claude" }),
};
const haiku: ModelChoice = { model: "claude-haiku-5-5", effort: "low" };
const sol: ModelChoice = { model: "gpt-6.2-sol", effort: "high" };

/** The tab of one branch, whose requests wait for the test's answers. */
function heldTab(t: TestContext) {
  reduceMotion(t);
  const held = heldApi(t);
  const nothing = () => undefined;
  const { result } = renderHook(() =>
    useAgentTab({
      projectId: "project",
      branchName: "jo/one",
      branchId: "made-branch",
      apply: nothing,
      onStarted: nothing,
      onSpent: nothing,
      models: readModels,
      events: undefined,
    }),
  );
  return { result, held };
}

/** Answer the request that waits, and let the tab take the answer. */
async function answer(
  held: ReturnType<typeof heldApi>,
  response: Response,
): Promise<void> {
  await act(async () => {
    held.answer(response);
    await setImmediate();
    await setImmediate();
  });
}

/**
 * Start the draft's session with "Check the footer", then, while the start
 * waits, pick Sol in the session that holds "Make it wider".
 */
async function pickDuringStart(t: TestContext) {
  const { result, held } = heldTab(t);
  act(() => result.current.openDraft());
  act(() => result.current.setText(draft, "Check the footer"));
  act(() => result.current.setText(session, "Make it wider"));
  await act(async () => {
    result.current.sendFrom(draft);
    await held.arrived(1);
  });
  const atSend = result.current.text(draft);
  act(() => result.current.pick(session, sol, true));
  return { result, held, atSend };
}

test("a pick of the other agent's model while the draft's start waits keeps the moved text and the pick in an open draft after the start succeeds", async (t) => {
  const { result, held, atSend } = await pickDuringStart(t);
  await answer(
    held,
    Response.json(agentSession({ id: "new" }), { status: 201 }),
  );
  assert.deepEqual(
    {
      atSend,
      sent: await bodies(held.requests),
      choice: result.current.choice,
      draft: result.current.text(draft),
      draftChoice: result.current.choiceOf(draft),
      session: result.current.text(session),
    },
    {
      atSend: "",
      sent: [{ message: "Check the footer", ...opusHigh }],
      choice: { selected: "draft", draft: true },
      draft: "Make it wider",
      draftChoice: sol,
      session: "",
    },
  );
});

test("a pick of the other agent's model while the draft's start waits leaves the refused start's text in front of the moved text, with the start's choice", async (t) => {
  const { result, held } = await pickDuringStart(t);
  await answer(held, busy());
  assert.deepEqual(
    {
      choice: result.current.choice,
      draft: result.current.text(draft),
      draftChoice: result.current.choiceOf(draft),
      refused: result.current.sentKey,
    },
    {
      choice: { selected: "draft", draft: true },
      draft: "Check the footer\nMake it wider",
      draftChoice: opusHigh,
      refused: "draft",
    },
  );
});

test("a pick of the other agent's model while a session's message waits moves none of the text that the message carries", async (t) => {
  const { result, held } = heldTab(t);
  act(() => result.current.pick(session, haiku, false));
  act(() => result.current.setText(session, "Make it wider"));
  await act(async () => {
    result.current.sendFrom(session);
    await held.arrived(1);
  });
  act(() => result.current.pick(session, sol, true));
  const moved = result.current.text(draft);
  await answer(held, accepted(2));
  assert.deepEqual(
    {
      moved,
      sent: await bodies(held.requests),
      draft: result.current.text(draft),
      session: result.current.text(session),
      sessionChoice: result.current.choiceOf(session),
      draftChoice: result.current.choiceOf(draft),
    },
    {
      moved: "",
      sent: [{ body: "Make it wider", ...haiku }],
      draft: "",
      session: "",
      sessionChoice: haiku,
      draftChoice: sol,
    },
  );
});

const triggers = {
  Send: () => fireEvent.click(screen.getByTestId("agent-send")),
  Enter: () =>
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Message Claude" }), {
      key: "Enter",
    }),
} as const;

test("Send and Enter each empty the field while the message goes, and a refusal puts the message back in the field", async (t) => {
  reduceMotion(t);
  const held = heldApi(t);
  const seen: Record<string, unknown> = {};
  for (const [name, trigger] of Object.entries(triggers)) {
    await drawOwnSession();
    fireEvent.change(screen.getByRole("textbox", { name: "Message Claude" }), {
      target: { value: "Keep my own words" },
    });
    trigger();
    const whileSent = fieldText();
    await answer(held, busy());
    seen[name] = { whileSent, after: fieldText() };
    cleanup();
  }
  const each = { whileSent: "", after: "Keep my own words" };
  assert.deepEqual(seen, { Send: each, Enter: each });
  assert.equal(held.requests.length, 2);
});
