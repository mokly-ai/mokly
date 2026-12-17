import assert from "node:assert/strict";
import { test } from "node:test";

import { projectSetupPrompt } from "../../../screens/account/setup-prompt";
import type { SetupPrompt } from "../../../screens/account/setup-prompt";

/*
 * The setup prompt of the finished project, as
 * `product-accounts-and-roles.md` defines it: the guide's prompt, whose
 * `npx @mokly/mokly init` names the project's config path when it is not
 * `mokly.config.json`, quoted for a POSIX shell when it needs quotes.
 */

/**
 * A prompt in the guide's form, around its one `npx @mokly/mokly init`. The
 * words are the test's own, because the package guide owns the real prompt.
 */
const prompt: SetupPrompt = {
  beforeInit: "Set up Mokly here.\n1. Run `",
  afterInit: "`.\n2. Check the catalogue.",
};

test("a project whose config is mokly.config.json gets the guide's prompt unchanged", () => {
  assert.equal(
    projectSetupPrompt(prompt, "mokly.config.json"),
    "Set up Mokly here.\n1. Run `npx @mokly/mokly init`.\n2. Check the catalogue.",
  );
});

test("another config path follows --config in the init command, from ./ when it starts with a hyphen, and quoted for a POSIX shell when it needs quotes", () => {
  const cases = [
    // The CLI reads a separate value that starts with a hyphen as an option,
    // so the same file is named from ./, also inside quotes.
    ["-first.json", "./-first.json"],
    ["-my config.json", "'./-my config.json'"],
    ["apps/web/mokly.config.json", "apps/web/mokly.config.json"],
    [
      "packages/ui-kit_2/v1.0/mokly.config.json",
      "packages/ui-kit_2/v1.0/mokly.config.json",
    ],
    ["mokly.json", "mokly.json"],
    ["apps/my web/mokly.config.json", "'apps/my web/mokly.config.json'"],
    ["apps/it's/mokly.config.json", "'apps/it'\\''s/mokly.config.json'"],
    ["apps/$HOME/mokly.config.json", "'apps/$HOME/mokly.config.json'"],
    ["apps/`id`/mokly.config.json", "'apps/`id`/mokly.config.json'"],
    ["~/mokly.config.json", "'~/mokly.config.json'"],
    ["apps/*/mokly.config.json", "'apps/*/mokly.config.json'"],
    ["apps/a;b&c/mokly.config.json", "'apps/a;b&c/mokly.config.json'"],
    ["apps/hey!/mokly.config.json", "'apps/hey!/mokly.config.json'"],
  ] as const;
  for (const [path, word] of cases)
    assert.equal(
      projectSetupPrompt(prompt, path),
      "Set up Mokly here.\n1. Run `npx @mokly/mokly init --config " +
        word +
        "`.\n2. Check the catalogue.",
      path,
    );
});
