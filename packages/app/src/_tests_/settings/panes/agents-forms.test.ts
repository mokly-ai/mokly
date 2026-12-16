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
 * Also the body that each form sends: a pasted token or key loses all its
 * whitespace, and an address only the whitespace around it.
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
      agent: "claude",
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

test("a pasted subscription token is sent without the whitespace inside it", async () => {
  const { accountLogin, nothingPasted } =
    await import("../../../settings/panes/agents-forms");
  const pasted = {
    ...nothingPasted,
    subscription: { token: "pasted-setup\n  -to\u00a0k\u0085en" },
  };
  assert.deepEqual(accountLogin("subscription", pasted), {
    kind: "subscription",
    token: "pasted-setup-token",
  });
});

test("a pasted workspace API key is sent without the whitespace inside it", async () => {
  const { workspaceLogin, nothingPasted } =
    await import("../../../settings/panes/agents-forms");
  const pasted = {
    ...nothingPasted,
    "api-key": { apiKey: "pasted-api\n  -k\u00a0ey" },
  };
  assert.deepEqual(workspaceLogin("api-key", pasted), {
    kind: "api-key",
    apiKey: "pasted-api-key",
  });
});

test("an own endpoint's key is sent without its whitespace, and its address keeps the space inside", async () => {
  const { accountLogin, nothingPasted } =
    await import("../../../settings/panes/agents-forms");
  const pasted = {
    ...nothingPasted,
    endpoint: {
      url: " \thttps://gateway.example.com/a b\n \u0085",
      apiKey: "pasted-endpoint\n  -k\u00a0ey",
    },
  };
  assert.deepEqual(accountLogin("endpoint", pasted), {
    kind: "endpoint",
    url: "https://gateway.example.com/a b",
    apiKey: "pasted-endpoint-key",
  });
});

test("a field of only whitespace has nothing to send, and a field with a value has something to send", async () => {
  const { filled, nothingPasted } =
    await import("../../../settings/panes/agents-forms");
  const holding = (token: string) => ({
    ...nothingPasted,
    subscription: { token },
  });
  assert.equal(filled("subscription", holding(" \u0085\n\u00a0")), false);
  assert.equal(filled("subscription", holding("pasted-setup-token")), true);
});
