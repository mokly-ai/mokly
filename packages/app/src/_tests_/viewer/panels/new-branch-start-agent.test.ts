import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

import { act, fireEvent, screen } from "@testing-library/react";

import { reduceMotion } from "../agent/own-session";

import { answering, drawDialog, proposed } from "./new-branch-fixture";

/*
 * A start of the New branch dialog owns the model choice that it sends: a
 * pick of a Claude model while a Codex start waits leaves the start Codex's,
 * so a refusal that no login can run it names Codex. Expo Router resolves to
 * the press doubles, and `@mokly/ui`, which exports only its ES modules,
 * through its `import` condition.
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

/**
 * The refusal of a start that no login can run. Mokly credits serve no Codex
 * turn, so its facts say that none are spent.
 */
function loginRequired(): Response {
  return Response.json(
    {
      error: {
        code: "failed-precondition",
        reason: "agent-login-required",
        message: "Connect a login to keep going.",
        request_id: "req_start_login",
        data: { plan: "team", creditsSpent: false, resetsAt: null },
      },
    },
    { status: 400 },
  );
}

/** Open the model menu, open All models in it, and pick a model there. */
async function pickModel(model: string): Promise<void> {
  fireEvent.click(screen.getByRole("button", { name: /^Model and effort: / }));
  // The menu draws its rows once the package has measured the face, in a
  // timer of its own, so each lookup waits for the row itself.
  fireEvent.click(
    await screen.findByRole(
      "menuitem",
      { name: "All models" },
      { timeout: 10_000 },
    ),
  );
  fireEvent.click(
    await screen.findByRole("menuitem", { name: model }, { timeout: 10_000 }),
  );
}

test("a pick of Claude while a Codex start waits leaves the start Codex's, so a refusal that no login can run it names Codex", async (t) => {
  reduceMotion(t);
  let refuse: (response: Response) => void = () => undefined;
  const refusal = new Promise<Response>((resolve) => (refuse = resolve));
  answering(t, () => refusal);
  await drawDialog();
  await screen.findByText(proposed, {}, { timeout: 10_000 });
  await pickModel("GPT-6.2 Sol");
  fireEvent.change(screen.getByRole("textbox", { name: "Message Codex" }), {
    target: { value: "Give the cards one height" },
  });
  await act(async () => {
    fireEvent.click(screen.getByTestId("new-branch-create"));
  });
  await pickModel("Opus 5.5");
  await act(async () => {
    refuse(loginRequired());
    for (let turn = 0; turn < 4; turn += 1)
      await new Promise((resolve) => setImmediate(resolve));
  });
  // The notice's title and its Connect, as a screen reader hears them.
  const connect = screen.queryAllByRole("button", { name: /^Connect / });
  assert.deepEqual(
    {
      title: screen.queryByText(/(Claude|Codex) login$|own login$/)
        ?.textContent,
      connect: connect.map(
        (button) => button.getAttribute("aria-label") ?? button.textContent,
      ),
    },
    { title: "Codex runs on your own login", connect: ["Connect Codex"] },
  );
});
