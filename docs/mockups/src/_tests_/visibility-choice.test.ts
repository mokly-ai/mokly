/**
 * The visibility choice of the two setup forms: the Visibility field above
 * Create project at the plan's default, with the line that says who can open
 * the project's publications, and the plan consequence of Private on the free
 * plan for an owner, whose Upgrade starts Checkout, and for everyone else.
 * `setup-upgrade.test.ts` holds Upgrade's write, its refusal and the Checkout
 * landing that it leads to.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { billing } from "../fixtures/product-states";
import { visibilityLines } from "../fixtures/project-visibility";

import type { Viewport } from "./catalogue-paths";
import { actions, destination, drawnPage, facts, links } from "./drawn-page";
import type { DrawnPage } from "./drawn-page";
import {
  choice,
  createProject,
  privateChosen,
  publicChosen,
  upgradeLandings,
} from "./visibility-reads";

const viewports: readonly Viewport[] = ["desktop", "mobile"];

/** The labels of the page's drawn actions, in document order. */
function actionLabels(page: DrawnPage): string[] {
  return actions(page).map(([, name]) => name);
}

test("the setup forms choose who opens the project at the free plan's Public", () => {
  // Each drawing of either form with its fields, and whether the choice waits:
  // while the workspace is read and while Create project's write runs.
  const forms = [
    ["product/account/choose-repository", false],
    ["product/account/choose-repository/empty", false],
    ["product/account/choose-repository/loading", true],
    ["product/account/choose-repository/suggestion-loading", false],
    ["product/account/choose-repository/open", false],
    ["product/account/choose-repository/one-account", false],
    ["product/account/choose-repository/slug-taken", false],
    ["product/account/choose-repository/slug-taken/empty", false],
    ["product/account/choose-repository/creating", true],
    ["product/account/choose-repository/cli", false],
    ["product/account/choose-repository/cli/empty", false],
    ["product/account/choose-repository/cli/loading", true],
    ["product/account/choose-repository/cli/error", false],
    ["product/account/choose-repository/cli/workspace-loading", true],
  ] as const;
  for (const viewport of viewports)
    for (const [id, waits] of forms) {
      const where = id + " " + viewport;
      const page = drawnPage(id, viewport);
      assert.deepEqual(
        choice(page, where),
        {
          name: "Visibility",
          options: publicChosen,
          disabled: waits,
          line: visibilityLines.public,
        },
        where,
      );
      // The choice says what the free plan's sentence said, so the form no
      // longer draws it, and Public on the free plan asks nothing of the plan.
      assert.ok(!page.html.includes(billing.publicProjects), where);
      assert.ok(!page.html.includes(billing.copy.privateVisibility), where);
      // The choice stands above the control that creates the project.
      const html = page.html;
      assert.ok(
        html.indexOf('role="radiogroup"') <
          html.lastIndexOf("firna-button-primary"),
        where,
      );
    }
  // A list that failed to load draws no form, so there is nothing to choose.
  for (const viewport of viewports)
    assert.ok(
      !drawnPage(
        "product/account/choose-repository/error",
        viewport,
      ).html.includes('role="radiogroup"'),
    );
});

test("Private on the free plan waits on Team and gives each reader their way on", () => {
  for (const viewport of viewports) {
    for (const { form: id, landing } of upgradeLandings) {
      const where = id + " " + viewport;
      const owner = drawnPage(id, viewport);
      assert.deepEqual(choice(owner, where).options, privateChosen, where);
      assert.equal(choice(owner, where).line, visibilityLines.private, where);
      assert.ok(owner.html.includes(billing.copy.privateVisibility), where);
      // The owner's Upgrade starts Checkout in one press. The catalogue cannot
      // draw Stripe, so it leads to the Checkout landing over the same form,
      // and no Billing pane opens in between.
      assert.deepEqual(
        links(owner, "Upgrade").map(destination),
        [landing],
        where,
      );
      assert.ok(!owner.html.includes("Open billing"), where);
      assert.ok(!owner.html.includes(billing.copy.askOwner), where);
      assert.deepEqual(
        createProject(owner, where),
        { disabled: true, links: 0 },
        where,
      );
    }
    for (const id of [
      "product/account/choose-repository/private/member",
      "product/account/choose-repository/cli/private/member",
    ]) {
      const where = id + " " + viewport;
      const member = drawnPage(id, viewport);
      assert.deepEqual(choice(member, where).options, privateChosen, where);
      assert.ok(member.html.includes(billing.copy.privateVisibility), where);
      assert.ok(member.html.includes(billing.copy.askOwner), where);
      assert.ok(!actionLabels(member).includes("Upgrade"), where);
      assert.ok(!member.html.includes("Open billing"), where);
      assert.deepEqual(
        createProject(member, where),
        { disabled: true, links: 0 },
        where,
      );
    }
  }
});

test("on Team the choice starts at Private and asks nothing of the plan", () => {
  // Each form on Team, and the finished project its Create project lands on:
  // the running build of a repository, or nothing publishing for the CLI.
  for (const viewport of viewports)
    for (const [id, finished] of [
      [
        "product/account/choose-repository/private/team",
        "product/account/project-created/private",
      ],
      [
        "product/account/choose-repository/cli/private/team",
        "product/account/project-created/private-cli",
      ],
    ] as const) {
      const where = id + " " + viewport;
      const team = drawnPage(id, viewport);
      assert.deepEqual(
        choice(team, where),
        {
          name: "Visibility",
          options: privateChosen,
          disabled: false,
          line: visibilityLines.private,
        },
        where,
      );
      assert.ok(!team.html.includes(billing.copy.privateVisibility), where);
      assert.ok(!actionLabels(team).includes("Upgrade"), where);
      assert.ok(!team.html.includes("Open billing"), where);
      assert.equal(createProject(team, where).disabled, false, where);
      // Create project lands on the finished project, which reads Private.
      assert.deepEqual(
        links(team, "Create project").map(destination),
        [finished],
        where,
      );
      assert.deepEqual(
        facts(drawnPage(finished, viewport)).filter(
          ([term]) => term === "Visibility",
        ),
        [["Visibility", "Private"]],
        finished,
      );
    }
});
