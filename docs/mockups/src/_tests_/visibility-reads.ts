/**
 * The readers of a setup form's drawn Visibility choice and of the control
 * that creates the project, which the visibility and Upgrade tests share.
 */

import assert from "node:assert/strict";

import { attribute, elements, label } from "./design-site-test-helpers";
import { links } from "./drawn-page";
import type { DrawnPage } from "./drawn-page";

/** The page's one choice: its name, its options, whether it waits, its line. */
export function choice(page: DrawnPage, where: string) {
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
export function createProject(page: DrawnPage, where: string) {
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

export const publicChosen = [
  ["Public", true],
  ["Private", false],
];

export const privateChosen = [
  ["Public", false],
  ["Private", true],
];

/**
 * Each form with Private chosen on the free plan by an owner, the form's
 * title, and the Checkout landing over it that the owner's Upgrade leads to.
 */
export const upgradeLandings = [
  {
    form: "product/account/choose-repository/private",
    title: "Choose a repository",
    landing: "product/settings/billing/repository-step",
  },
  {
    form: "product/account/choose-repository/cli/private",
    title: "Publish with the CLI",
    landing: "product/settings/billing/cli-form",
  },
] as const;
