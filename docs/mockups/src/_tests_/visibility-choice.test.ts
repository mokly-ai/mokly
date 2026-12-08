/**
 * The visibility choice of the two setup forms: the Visibility field above
 * Create project at the plan's default, with the line that says who can open
 * the project's publications, the plan consequence of Private on the free
 * plan for an owner and for everyone else, and the Billing pane that an
 * owner's Open billing opens over the form that offered it, whose ways out
 * return to that form.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { parse } from "parse5";

import { billing, visibilityLines } from "../fixtures/product-states";

import type { Viewport } from "./catalogue-paths";
import {
  attribute,
  byClass,
  elements,
  label,
} from "./design-site-test-helpers";
import { destination, drawnPage, facts, links, only } from "./drawn-page";
import type { DrawnPage } from "./drawn-page";

const viewports: readonly Viewport[] = ["desktop", "mobile"];

/** The page's one choice: its name, its options, whether it waits, its line. */
function choice(page: DrawnPage, where: string) {
  const [group, ...more] = elements(
    page.main,
    (element) => attribute(element, "role") === "radiogroup",
  );
  assert.ok(group, where + " draws no choice");
  assert.equal(more.length, 0, where + " draws more than one choice");
  const radios = elements(
    group,
    (element) => attribute(element, "role") === "radio",
  );
  const lineId = attribute(group, "aria-describedby");
  const [line] = elements(
    page.main,
    (element) => lineId !== undefined && attribute(element, "id") === lineId,
  );
  return {
    name: attribute(group, "aria-label"),
    options: radios.map((radio) => [
      label(radio),
      attribute(radio, "aria-checked") === "true",
    ]),
    disabled: radios.every(
      (radio) => attribute(radio, "aria-disabled") === "true",
    ),
    line: line ? label(line) : undefined,
  };
}

/** Create project's one control on the page, and whether it is disabled. */
function createProject(page: DrawnPage, where: string) {
  const [create, ...more] = elements(
    page.main,
    (element) =>
      attribute(element, "data-testid") === "firna-button-primary" &&
      label(element) === "Create project",
  );
  assert.ok(create, where + " draws no Create project");
  assert.equal(more.length, 0, where);
  return {
    disabled: attribute(create, "aria-disabled") === "true",
    links: links(page, "Create project").length,
  };
}

const publicChosen = [
  ["Public", true],
  ["Private", false],
];
const privateChosen = [
  ["Public", false],
  ["Private", true],
];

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
    for (const [id, billingPane] of [
      [
        "product/account/choose-repository/private",
        "product/settings/billing/repository-step",
      ],
      [
        "product/account/choose-repository/cli/private",
        "product/settings/billing/cli-form",
      ],
    ] as const) {
      const where = id + " " + viewport;
      const owner = drawnPage(id, viewport);
      assert.deepEqual(choice(owner, where).options, privateChosen, where);
      assert.equal(choice(owner, where).line, visibilityLines.private, where);
      assert.ok(owner.html.includes(billing.copy.privateVisibility), where);
      assert.deepEqual(
        links(owner, "Open billing").map(destination),
        [billingPane],
        where,
      );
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

test("Open billing opens the Billing pane over the form that offered it, or in its place, and its way out returns to that form", () => {
  // Each form's Billing drawing, the form's title, and the form with Private
  // chosen that the dialog's Close and the compact bar's way back return to.
  for (const [id, form, close] of [
    [
      "product/settings/billing/repository-step",
      "Choose a repository",
      "product/account/choose-repository/private",
    ],
    [
      "product/settings/billing/cli-form",
      "Publish with the CLI",
      "product/account/choose-repository/cli/private",
    ],
  ] as const) {
    // The dialog opens over the form on a wide surface. On a compact one the
    // full-screen route replaces the form, as every pane's route does.
    for (const viewport of viewports) {
      const page = drawnPage(id, viewport);
      assert.ok(page.html.includes("Upgrade to Team"), id + " " + viewport);
      assert.equal(
        byClass(parse(page.html), "fo-settings-backdrop").length,
        viewport === "desktop" ? 1 : 0,
        id + " " + viewport,
      );
    }
    // The form beneath is the one the reader left, Private chosen, and Close
    // returns to it. It keeps no landmark or heading of its own.
    const where = id + " desktop";
    const page = drawnPage(id, "desktop");
    const [backdrop] = byClass(parse(page.html), "fo-settings-backdrop");
    assert.ok(backdrop, where);
    assert.equal(attribute(backdrop, "aria-hidden"), "true", where);
    assert.equal(label(only(backdrop, "fo-account-heading")), form, where);
    assert.ok(label(backdrop).includes(billing.copy.privateVisibility), where);
    assert.deepEqual(
      elements(backdrop, (element) => ["main", "h1"].includes(element.tagName)),
      [],
      where,
    );
    assert.deepEqual(links(page, "Close").map(destination), [close], where);
    // A setup form names no project, so the rail has no Project section.
    assert.deepEqual(
      byClass(only(page.main, "fo-dialog-sections"), "fo-group-label").map(
        label,
      ),
      ["You", "Workspace"],
      where,
    );
    // On a compact surface the bar goes back to that same form, in place of
    // the settings index, named by the title that the form's heading shows.
    const back = only(drawnPage(id, "mobile").main, "fo-layer-back");
    assert.deepEqual([label(back), destination(back)], [form, close], id);
  }
  // The Billing route that the settings index opens goes back to the index.
  const index = only(
    drawnPage("product/settings/billing", "mobile").main,
    "fo-layer-back",
  );
  assert.deepEqual(
    [label(index), destination(index)],
    ["Settings", "product/settings/sections"],
  );
});
