import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { createElement } from "react";

import type { SetupPrompt } from "../../../screens/account/setup-prompt";

/*
 * Set up with an agent on the finished project, as
 * `product-accounts-and-roles.md` and `product-mockups-account.md` define it,
 * mounted in a DOM with the package's own Button, so a press runs the copy
 * as the page runs it. Expo Router resolves to the press doubles, because it
 * cannot load outside its runtime. The hook belongs to this file's own test
 * process, so the section loads after it.
 */
const pressDoubles = new URL("../../press-doubles.ts", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "expo-router")
      return { url: pressDoubles, shortCircuit: true };
    return next(specifier, context);
  },
});

/**
 * A prompt in the guide's form, around its one `npx @mokly/mokly init`. The
 * words are the test's own, because the package guide owns the real prompt.
 */
const prompt: SetupPrompt = {
  beforeInit: "Set up Mokly here.\n1. Run `",
  afterInit: "`.\n2. Check the catalogue.",
};

/**
 * Give the page a clipboard that answers each write with `answer`, and
 * record each text it is given. The page's own clipboard returns after the
 * test.
 */
function useClipboard(
  t: TestContext,
  answer: () => Promise<void>,
): readonly string[] {
  const written: string[] = [];
  const own = Object.getOwnPropertyDescriptor(window.navigator, "clipboard");
  Object.defineProperty(window.navigator, "clipboard", {
    configurable: true,
    value: {
      writeText: (text: string) => {
        written.push(text);
        return answer();
      },
    },
  });
  t.after(() => {
    if (own) Object.defineProperty(window.navigator, "clipboard", own);
    else Reflect.deleteProperty(window.navigator, "clipboard");
  });
  return written;
}

/** Draw the section for a config path, or for a project still being read. */
async function drawSection(configPath: string | undefined) {
  const { AgentSetup } = await import("../../../screens/account/agent-setup");
  render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(AgentSetup, { prompt, configPath }),
    }),
  );
  return screen.getByRole("region", { name: "Set up with an agent" });
}

/** Press one control, and let the clipboard's answer settle. */
async function press(control: HTMLElement): Promise<void> {
  await act(async () => {
    fireEvent.click(control);
    for (let step = 0; step < 5; step += 1) await setImmediate();
  });
}

test("the prompt names the project's config path in its init command, and Copy prompt copies the prompt as it shows", async (t) => {
  const written = useClipboard(t, () => Promise.resolve());
  const section = await drawSection("apps/web/mokly.config.json");
  const shown =
    "Set up Mokly here.\n1. Run `npx @mokly/mokly init --config apps/web/mokly.config.json`.\n2. Check the catalogue.";
  assert.equal(
    within(section).getByRole("heading", { level: 2 }).textContent,
    "Set up with an agent",
  );
  assert.equal(section.querySelector("pre")?.textContent, shown);

  await press(within(section).getByRole("button", { name: "Copy prompt" }));
  assert.deepEqual(written, [shown]);
  assert.equal(
    within(section).getByTestId("copy-prompt").textContent,
    "Copied",
  );
});

test("a browser that refuses the copy keeps the prompt and Copy prompt, and says how to copy it by hand", async (t) => {
  const written = useClipboard(t, () => Promise.reject(new Error("refused")));
  const section = await drawSection("mokly.config.json");
  const shown =
    "Set up Mokly here.\n1. Run `npx @mokly/mokly init`.\n2. Check the catalogue.";

  await press(within(section).getByRole("button", { name: "Copy prompt" }));
  assert.deepEqual(written, [shown]);
  assert.deepEqual(
    within(section)
      .queryAllByRole("alert")
      .map((alert) => alert.textContent),
    ["Copying didn’t work here. Select the prompt above and copy it."],
  );
  assert.equal(
    within(section).getByTestId("copy-prompt").textContent,
    "Copy prompt",
  );
  assert.equal(section.querySelector("pre")?.textContent, shown);
});

test("while the project is read, the prompt waits as one bar a line and Copy prompt draws itself disabled", async (t) => {
  const written = useClipboard(t, () => Promise.resolve());
  const section = await drawSection(undefined);
  assert.equal(section.querySelectorAll("pre").length, 0);
  const frame = section.querySelector(".fo-agent-prompt");
  assert.equal(frame?.getAttribute("aria-hidden"), "true");
  assert.deepEqual(
    [...section.querySelectorAll<HTMLElement>(".fo-wait-text")].map(
      (bar) => bar.style.width,
    ),
    ["58%", "100%", "74%"],
  );
  assert.equal(section.textContent?.includes("Set up Mokly here."), false);

  const copy = within(section).getByRole("button", { name: "Copy prompt" });
  assert.equal(copy.getAttribute("aria-disabled"), "true");
  await press(copy);
  assert.deepEqual(written, []);
});
