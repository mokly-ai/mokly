/**
 * The setup prompt on the finished project, as `product-accounts-and-roles.md`
 * and `product-mockups-account.md` define it: Set up with an agent follows
 * Open project with the prompt of the setup guide and Copy prompt. The
 * prompt's command names the project's config path when it is not
 * `mokly.config.json`, and the prompt shows only when the read gives the path.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { setupPrompt } from "../fixtures/setup-prompt";

import {
  attribute,
  byClass,
  childElements,
  label,
  textContent,
} from "./design-site-test-helpers";
import { controlStates, drawnPage, only } from "./drawn-page";
import type { DrawnPage } from "./drawn-page";

const viewports = ["desktop", "mobile"] as const;

/** The guide's prompt with `--config` and a path in its command. */
function withConfig(path: string): string[] {
  const lines = setupPrompt.split("\n");
  assert.equal(lines[1], "1. Run `npx @mokly/mokly init`.");
  return [
    lines[0]!,
    `1. Run \`npx @mokly/mokly init --config ${path}\`.`,
    ...lines.slice(2),
  ];
}

/** The body's parts, by their first class, in order. */
function parts(page: DrawnPage): string[] {
  return childElements(only(page.main, "fo-account-body")).map(
    (part) => (attribute(part, "class") ?? part.tagName).split(/\s+/)[0]!,
  );
}

test("the finished project shows the setup prompt for its config path beneath Open project", () => {
  const cases = [
    [
      "product/account/project-created",
      withConfig("apps/web/mokly.config.json"),
    ],
    [
      "product/account/project-created/private",
      withConfig("apps/web/mokly.config.json"),
    ],
    ["product/account/project-created/empty", setupPrompt.split("\n")],
    ["product/account/project-created/private-cli", setupPrompt.split("\n")],
    // A refused copy leaves the prompt, unchanged, above its control.
    [
      "product/account/project-created/copy-refused",
      withConfig("apps/web/mokly.config.json"),
    ],
  ] as const;
  for (const viewport of viewports)
    for (const [id, prompt] of cases) {
      const where = id + " " + viewport;
      const page = drawnPage(id, viewport);
      assert.deepEqual(
        parts(page).slice(-2),
        ["fo-account-actions", "fo-agent-setup"],
        where,
      );
      const section = only(page.main, "fo-agent-setup");
      const [title] = childElements(section);
      assert.equal(title?.tagName, "h2", where);
      assert.equal(label(title!), "Set up with an agent", where);
      assert.equal(
        attribute(section, "aria-labelledby"),
        attribute(title!, "id"),
        where,
      );
      const shown = only(section, "fo-agent-prompt");
      assert.equal(shown.tagName, "pre", where);
      assert.deepEqual(textContent(shown).split("\n"), [...prompt], where);
      assert.deepEqual(controlStates(section), [["Copy prompt", false]], where);
    }
});

test("the prompt waits for the config path and a failed read shows none", () => {
  for (const viewport of viewports) {
    const waiting = drawnPage(
      "product/account/project-created/loading",
      viewport,
    );
    const section = only(waiting.main, "fo-agent-setup");
    assert.equal(
      label(only(section, "fo-agent-setup-title")),
      "Set up with an agent",
    );
    const frame = only(section, "fo-agent-prompt");
    assert.equal(attribute(frame, "aria-hidden"), "true", viewport);
    assert.equal(label(frame), "", viewport);
    assert.equal(
      byClass(frame, "fo-wait-text").length,
      setupPrompt.split("\n").length,
    );
    assert.ok(!waiting.html.includes("@mokly/mokly init"), viewport);
    assert.deepEqual(controlStates(section), [["Copy prompt", true]], viewport);
    const failed = drawnPage("product/account/project-created/error", viewport);
    assert.equal(byClass(failed.main, "fo-agent-setup").length, 0, viewport);
    assert.ok(!failed.html.includes("Copy prompt"), viewport);
  }
});
