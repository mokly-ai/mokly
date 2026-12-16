/**
 * The Agent tab of a Codex session says Codex wherever a Claude session says
 * Claude: in the composer's field, a failed turn and the line of a skipped
 * login. Its no-login notice offers Connect Codex alone, with no line of
 * Mokly credits, because Mokly credits serve Claude alone. The line of the
 * starter's own refused Codex login offers Replace, which opens his pane on
 * that login, and the workspace's line offers none and has no credit line
 * under it.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { agentCopy } from "../fixtures/agent-copy";
import { agentPanes } from "../screens/product/settings/agents-pane";
import { codexPath } from "../screens/product/viewer/agent-codex-screens";

import { situation, viewports } from "./agent-login-pages";
import { named, skippedLine } from "./agent-notice-pages";
import {
  attribute,
  byClass,
  elements,
  label,
} from "./design-site-test-helpers";
import { buttonsIn, destination, drawnPage, only } from "./drawn-page";
import type { DrawnPage } from "./drawn-page";
import { agentPanelSituations } from "./situations/agent-panel";

/** The path of one drawing of the Codex session, by its name. */
function codex(name?: string): string {
  const path = name === undefined ? codexPath : codexPath + "/" + name;
  assert.ok(
    agentPanelSituations.some((candidate) => candidate.path === path),
    path,
  );
  return path;
}

/** What the composer's field shows while it is empty, if a field shows. */
function fields(page: DrawnPage): string[] {
  return elements(page.main, (element) => element.tagName === "textarea").map(
    (field) => attribute(field, "placeholder") ?? "",
  );
}

/** The titles of the failed turns in the log. */
function failures(page: DrawnPage): string[] {
  return byClass(page.main, "mbk-agent-failure-title").map(label);
}

test("a Codex session's composer says Message Codex", () => {
  for (const path of [codex(), codex("failed"), codex("refused")])
    for (const viewport of viewports)
      assert.deepEqual(
        fields(drawnPage(path, viewport)),
        [agentCopy.composer.field("Codex")],
        path + " " + viewport,
      );
});

test("a failed Codex turn says that Codex couldn’t finish it", () => {
  for (const viewport of viewports)
    assert.deepEqual(
      failures(drawnPage(codex("failed"), viewport)),
      ["Codex couldn’t finish this turn"],
      viewport,
    );
});

test("no Codex login offers Connect Codex alone, with no line of Mokly credits", () => {
  for (const viewport of viewports) {
    const page = drawnPage(codex("no-login"), viewport);
    const notice = only(page.main, "mbk-agent-notice");
    assert.equal(
      label(only(notice, "mbk-agent-notice-title")),
      "Keep going with your own Codex login",
      viewport,
    );
    assert.deepEqual(byClass(notice, "mbk-agent-notice-detail"), [], viewport);
    assert.deepEqual(
      buttonsIn(notice).map((control) => [
        label(control),
        destination(control),
      ]),
      [["Connect Codex", "product/settings/agents"]],
      viewport,
    );
    assert.deepEqual(fields(page), [], viewport);
  }
});

test("the line of a skipped own Codex login offers Replace to his pane on that login", () => {
  const refusedPane = situation(agentPanes.personal.id, "refused-codex");
  for (const viewport of viewports) {
    const line = skippedLine(drawnPage(codex("refused"), viewport));
    assert.equal(named(line), "Your Codex login stopped working", viewport);
    assert.deepEqual(
      buttonsIn(line).map((control) => [label(control), destination(control)]),
      [[agentCopy.skipped.action, refusedPane]],
      viewport,
    );
  }
});

test("the workspace's refused Codex login fails the turn, and its line offers no Replace and no credit line", () => {
  for (const viewport of viewports) {
    const page = drawnPage(codex("workspace"), viewport);
    const line = skippedLine(page);
    assert.equal(
      named(line),
      "This workspace’s Codex login stopped working",
      viewport,
    );
    assert.deepEqual(buttonsIn(line).map(label), [], viewport);
    assert.deepEqual(
      byClass(page.main, "mbk-agent-line").map(named),
      [named(line)],
      viewport,
    );
    assert.deepEqual(
      failures(page),
      ["Codex couldn’t finish this turn"],
      viewport,
    );
  }
});
