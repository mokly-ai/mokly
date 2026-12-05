import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement } from "react";

import type { AgentLoginKind } from "../../../api/types";
import { tabAt } from "../../page-window";
import { draw, recordingPage } from "../../server-render";

/**
 * What each kind's form of the Connect modal asks of the browser: a pasted
 * token or key is masked and asks for no saved password, and none of the
 * fields, the endpoint's address included, is rewritten by the keyboard.
 */

/** What one input asks of the browser and the keyboard. */
interface Asks {
  type: string | undefined;
  autoComplete: string | undefined;
  autoCapitalize: string | undefined;
  autoCorrect: string | undefined;
  spellCheck: string | undefined;
}

/** The inputs that one kind's form draws, by their name. */
async function inputs(kind: AgentLoginKind): Promise<Record<string, Asks>> {
  const { KindForm, nothingPasted } =
    await import("../../../settings/panes/agents-forms");
  const { html } = draw(
    recordingPage(tabAt()).page,
    createElement(KindForm, {
      kind,
      whose: "your",
      pasted: nothingPasted,
      onPaste: () => undefined,
      disabled: false,
      error: () => undefined,
      autoFocus: false,
    }),
  );
  const found: Record<string, Asks> = {};
  for (const tag of html.match(/<input [^>]*>/g) ?? []) {
    const attribute = (name: string) =>
      new RegExp(` ${name}="([^"]*)"`).exec(tag)?.[1];
    found[attribute("id") ?? "unnamed"] = {
      type: attribute("type"),
      autoComplete: attribute("autoComplete"),
      autoCapitalize: attribute("autoCapitalize"),
      autoCorrect: attribute("autoCorrect"),
      spellCheck: attribute("spellCheck"),
    };
  }
  return found;
}

/** A pasted secret: masked, with no saved password offered. */
const secret: Asks = {
  type: "password",
  autoComplete: "off",
  autoCapitalize: "none",
  autoCorrect: "off",
  spellCheck: "false",
};

test("a pasted token or key is masked with no saved password, and the address is kept as typed", async () => {
  assert.deepEqual(await inputs("subscription"), {
    "agent-login-token": secret,
  });
  assert.deepEqual(await inputs("api-key"), { "agent-login-key": secret });
  assert.deepEqual(await inputs("endpoint"), {
    "agent-login-address": { ...secret, type: "text" },
    "agent-login-endpoint-key": secret,
  });
});
