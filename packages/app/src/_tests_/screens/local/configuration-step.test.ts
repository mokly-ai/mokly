import "../../dom";

import assert from "node:assert/strict";
import test from "node:test";

import { act, fireEvent } from "@testing-library/react";

import type { AddRepositoryResult } from "../../../../../desktop/src/local-bridge";

import { bareLocal, configPath, heading, press } from "./first-run-page";
import type { View } from "./first-run-page";

/** A pick of `/reader/code/site`, whose checkout tracks `configurations`. */
function pick(configurations: string[]) {
  return async () => ({
    status: "read" as const,
    folder: "/reader/code/site",
    repositoryFolder: "/reader/code/site",
    name: "site",
    configurations,
  });
}

/** An add that the shell answers with `result`, which records each path. */
function addAnswering(result: AddRepositoryResult) {
  const sent: string[] = [];
  return {
    sent,
    addRepository: async (_folder: string, path: string) => {
      sent.push(path);
      return result;
    },
  };
}

/** Each found path in the order of the row, with whether it is pressed. */
function foundRow(view: View) {
  return view
    .getAllByRole("group")
    .flatMap((group) => Array.from(group.querySelectorAll("button")))
    .map((chip) => [chip.textContent, chip.getAttribute("aria-pressed")]);
}

async function type(view: View, text: string) {
  await act(async () =>
    fireEvent.change(view.getByLabelText("Config path"), {
      target: { value: text },
    }),
  );
}

const untracked =
  "Choose a mokly.config.json that Git tracks in this checkout.";

test("Open sends the found path that the field holds exactly, and typed text without its outer spaces", async (t) => {
  const add = addAnswering({ status: "unavailable" });
  const view = await bareLocal(t, {
    chooseFolder: pick([" docs/mokly.config.json", "docs/mokly.config.json"]),
    addRepository: add.addRepository,
  });
  await press(view, "Choose folder");
  const [spaced, plain] = view.getAllByRole("button", {
    name: "docs/mokly.config.json",
  });
  assert.ok(spaced && plain);
  await act(async () => fireEvent.click(plain));
  await act(async () => fireEvent.click(spaced));
  assert.deepEqual(foundRow(view), [
    [" docs/mokly.config.json", "true"],
    ["docs/mokly.config.json", "false"],
  ]);
  await press(view, "Open");

  await type(view, "site/mokly.config.json ");
  await press(view, "Open");
  assert.deepEqual(add.sent, [
    " docs/mokly.config.json",
    "site/mokly.config.json",
  ]);
});

test("Open with a path that the checkout does not track keeps the path and says why on the field until the reader picks another", async (t) => {
  const add = addAnswering({
    status: "configuration-missing",
    configurations: ["apps/site/mokly.config.json"],
  });
  const view = await bareLocal(t, {
    chooseFolder: pick(["mokly.config.json", "apps/site/mokly.config.json"]),
    addRepository: add.addRepository,
  });
  await press(view, "Choose folder");
  await type(view, "apps/web/mokly.config.json");
  await press(view, "Open");
  assert.deepEqual(add.sent, ["apps/web/mokly.config.json"]);
  assert.equal(heading(view), "Choose a configuration");
  assert.equal(configPath(view), "apps/web/mokly.config.json");
  // The field says the cause, once: nothing stands above Open.
  assert.deepEqual(
    view.getAllByRole("alert").map((alert) => alert.textContent),
    [untracked],
  );
  assert.equal(
    view.getByLabelText("Config path").getAttribute("aria-invalid"),
    "true",
  );
  assert.deepEqual(foundRow(view), [["apps/site/mokly.config.json", "false"]]);

  await press(view, "apps/site/mokly.config.json");
  assert.equal(configPath(view), "apps/site/mokly.config.json");
  assert.equal(view.queryByRole("alert")?.textContent, undefined);
});
