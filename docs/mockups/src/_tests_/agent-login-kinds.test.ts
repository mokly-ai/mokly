/**
 * The kinds of login that Connect offers for each agent. Connect Codex offers
 * an API key or an own endpoint over both panes, with no subscription,
 * because Mokly offers no ChatGPT sign-in yet. Its API key form names the
 * reader's OpenAI account and links OpenAI's page of API keys, and its own
 * endpoint form names the OpenAI Responses API. Connect Claude keeps its
 * subscription on the member's pane alone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { LoginAgent, LoginScope } from "../fixtures/agent-logins";
import { sample } from "../fixtures/product";
import { stateScreenPath } from "../fixtures/product-states";
import { agentPanes } from "../screens/product/settings/agents-pane";

import {
  agents,
  agentSituations,
  scopes,
  situation,
  viewports,
} from "./agent-login-pages";
import {
  attribute,
  byClass,
  elements,
  label,
} from "./design-site-test-helpers";
import type { Element } from "./design-site-test-helpers";
import { drawnPage, linksIn, only } from "./drawn-page";

/** The kinds of login that each pane's Connect offers for each agent. */
const kinds = {
  Claude: {
    personal: ["Subscription", "API key", "Own endpoint"],
    workspace: ["API key", "Own endpoint"],
  },
  Codex: {
    personal: ["API key", "Own endpoint"],
    workspace: ["API key", "Own endpoint"],
  },
} as const satisfies Record<LoginAgent, Record<LoginScope, readonly string[]>>;

/** Whose OpenAI account an API key of each pane belongs to. */
const whose = {
  personal: "your",
  workspace: sample.workspace + "’s",
} as const satisfies Record<LoginScope, string>;

/** The Connect modal that a drawing opened over its pane. */
function modal(path: string, viewport: (typeof viewports)[number]): Element {
  return only(drawnPage(path, viewport).main, "fo-settings-modal-layer");
}

/** The modal's kinds of login, and the one that it shows the form of. */
function kindSwitch(node: Element): [string[], string | undefined] {
  const radios = elements(
    node,
    (element) => attribute(element, "role") === "radio",
  );
  const name = (radio: Element) =>
    attribute(radio, "aria-label") ?? label(radio);
  return [
    radios.map(name),
    radios
      .filter((radio) => attribute(radio, "aria-checked") === "true")
      .map(name)[0],
  ];
}

/** The modal's lines of help, which stand above its fields. */
function help(node: Element): string[] {
  return byClass(node, "fo-copy").map(label);
}

test("each pane's Connect offers the kinds of login of its agent", () => {
  for (const scope of scopes)
    for (const agent of agents)
      for (const viewport of viewports) {
        const path = situation(
          agentPanes[scope].id,
          agentSituations[agent].connect,
        );
        const at = path + " " + viewport;
        const node = modal(path, viewport);
        assert.equal(
          label(only(node, "fo-viewer-panel-title")),
          "Connect " + agent,
          at,
        );
        assert.deepEqual(kindSwitch(node)[0], kinds[agent][scope], at);
      }
});

test("Connect Codex asks for an API key of an OpenAI account, with OpenAI's page of keys", () => {
  for (const scope of scopes)
    for (const viewport of viewports) {
      const path = agentPanes[scope].connect.Codex;
      const at = path + " " + viewport;
      const node = modal(path, viewport);
      assert.deepEqual(kindSwitch(node), [kinds.Codex[scope], "API key"], at);
      assert.deepEqual(
        help(node),
        ["Paste an API key of " + whose[scope] + " OpenAI account."],
        at,
      );
      assert.deepEqual(
        linksIn(node)
          .filter((link) => attribute(link, "href")?.startsWith("https://"))
          .map((link) => [label(link), attribute(link, "href")]),
        [["Make one on OpenAI", "https://platform.openai.com/api-keys"]],
        at,
      );
    }
});

test("Connect Codex on an own endpoint names the OpenAI Responses API", () => {
  for (const scope of scopes)
    for (const viewport of viewports) {
      const path = stateScreenPath(agentPanes[scope].connect.Codex, "endpoint");
      const at = path + " " + viewport;
      const node = modal(path, viewport);
      assert.deepEqual(
        kindSwitch(node),
        [kinds.Codex[scope], "Own endpoint"],
        at,
      );
      assert.deepEqual(
        help(node),
        ["An address that serves the OpenAI Responses API."],
        at,
      );
    }
});
