import "../../dom";

import assert from "node:assert/strict";
import test from "node:test";

import type { AddRepositoryResult } from "../../../../../desktop/src/local-bridge";

import {
  bareLocal,
  chooseConfig,
  configPath,
  heading,
  press,
  typeCustomPath,
} from "./first-run-page";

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

const untracked =
  "Choose a mokly.config.json that Git tracks in this checkout.";

test("Open sends the found path that the select holds exactly, and typed text without its outer spaces", async (t) => {
  const add = addAnswering({ status: "unavailable" });
  const view = await bareLocal(t, {
    chooseFolder: pick([" docs/mokly.config.json", "docs/mokly.config.json"]),
    addRepository: add.addRepository,
  });
  await press(view, "Choose folder");
  await chooseConfig(view, "docs/mokly.config.json");
  await chooseConfig(view, " docs/mokly.config.json");
  assert.equal(configPath(view), " docs/mokly.config.json");
  await press(view, "Open");

  await typeCustomPath(view, "site/mokly.config.json ");
  await press(view, "Open");
  assert.deepEqual(add.sent, [
    " docs/mokly.config.json",
    "site/mokly.config.json",
  ]);
});

test("Open with a path that the checkout does not track keeps the path and says why on its field until the reader chooses another", async (t) => {
  const add = addAnswering({
    status: "configuration-missing",
    configurations: ["apps/site/mokly.config.json"],
  });
  const view = await bareLocal(t, {
    chooseFolder: pick(["mokly.config.json", "apps/site/mokly.config.json"]),
    addRepository: add.addRepository,
  });
  await press(view, "Choose folder");
  await typeCustomPath(view, "apps/web/mokly.config.json");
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
    view.getByLabelText("Custom path").getAttribute("aria-invalid"),
    "true",
  );

  // The select offers the one configuration that the checkout tracks.
  assert.deepEqual(await chooseConfig(view, "apps/site/mokly.config.json"), [
    "apps/site/mokly.config.json",
    "Custom path",
  ]);
  assert.equal(configPath(view), "apps/site/mokly.config.json");
  assert.equal(view.queryByRole("alert")?.textContent, undefined);
});
