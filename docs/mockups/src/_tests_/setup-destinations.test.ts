/**
 * The setup destinations: every link whose destination depends on whether the
 * workspace has a connected GitHub account, on whether the new project can
 * build, or on its visibility, takes that fact explicitly and lands on a
 * drawing that agrees with it.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { onboarding } from "../fixtures/product-states";
import {
  cliForm,
  projectCreated,
  setupStep,
} from "../screens/product/setup-destinations";
import type { Installation } from "../screens/product/setup-destinations";

import { destination, drawnPage, facts, links, stepsDone } from "./drawn-page";
import { inventoryPages } from "./product-inventory";

const installations: readonly Installation[] = [
  "connected",
  "suspended",
  "absent",
];

/** Each pair of the new project's builds and visibility, and where it lands. */
const finishedProjects = [
  ["available", "public", "product/account/project-created"],
  ["unavailable", "public", "product/account/project-created/empty"],
  ["available", "private", "product/account/project-created/private"],
  ["unavailable", "private", "product/account/project-created/private-cli"],
] as const;

test("each destination is a drawn page chosen by the context it is given", () => {
  const drawn = new Set(inventoryPages().map(({ path }) => path));
  for (const installation of installations)
    for (const path of [setupStep(installation), cliForm(installation)])
      assert.ok(drawn.has(path), installation + " " + path);
  assert.deepEqual(installations.map(setupStep), [
    "product/account/choose-repository",
    "product/account/install-app",
    "product/account/install-app",
  ]);
  assert.deepEqual(installations.map(cliForm), [
    "product/account/choose-repository/cli",
    "product/account/choose-repository/cli/empty",
    "product/account/choose-repository/cli/empty",
  ]);
  // A private project reads Private on a drawing of its own, of the running
  // build or, for a project that cannot build, of nothing publishing yet.
  for (const [builds, visibility, path] of finishedProjects) {
    const where = builds + " " + visibility;
    assert.equal(projectCreated(builds, visibility), path, where);
    assert.ok(drawn.has(path), path);
  }
});

test("the CLI form a workspace reaches goes back where it came from and claims only what is done", () => {
  for (const installation of installations)
    for (const viewport of ["desktop", "mobile"] as const) {
      const form = drawnPage(cliForm(installation), viewport);
      assert.deepEqual(
        links(form, "Back").map(destination),
        [setupStep(installation)],
        installation,
      );
      assert.equal(
        stepsDone(form),
        installation === "connected" ? 2 : 1,
        installation,
      );
    }
});

test("each creation link lands on the finished project its build context draws", () => {
  for (const viewport of ["desktop", "mobile"] as const) {
    assert.deepEqual(
      links(
        drawnPage("product/account/choose-repository", viewport),
        "Create project",
      ).map(destination),
      [projectCreated("available", "public")],
    );
    assert.deepEqual(
      links(
        drawnPage("product/account/choose-repository/cli", viewport),
        "Create project",
      ).map(destination),
      [projectCreated("unavailable", "public")],
    );
    // On Team each form creates the project private, so it lands on the
    // finished project that reads Private, which cannot build when the CLI
    // form created it.
    assert.deepEqual(
      links(
        drawnPage("product/account/choose-repository/private/team", viewport),
        "Create project",
      ).map(destination),
      [projectCreated("available", "private")],
    );
    assert.deepEqual(
      links(
        drawnPage(
          "product/account/choose-repository/cli/private/team",
          viewport,
        ),
        "Create project",
      ).map(destination),
      [projectCreated("unavailable", "private")],
    );
  }
});

test("each finished project holds the config path its form sent", () => {
  // The repository step sends the path found in the repository, and the CLI
  // form sends the default name; the project's pages say the same.
  const sent = [
    [projectCreated("available", "public"), onboarding.configPaths[0]],
    ["product/settings/project", onboarding.configPaths[0]],
    [projectCreated("unavailable", "public"), onboarding.config],
    ["product/settings/project/no-builds", onboarding.config],
  ] as const;
  for (const viewport of ["desktop", "mobile"] as const)
    for (const [id, config] of sent)
      assert.deepEqual(
        facts(drawnPage(id, viewport)).filter(([term]) => term === "Config"),
        [["Config", config]],
        id + " " + viewport,
      );
});
