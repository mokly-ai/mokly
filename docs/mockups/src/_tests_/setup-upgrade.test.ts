/**
 * The owner's Upgrade on the two setup forms, with Private chosen on the free
 * plan: its write, which leaves for Stripe's Checkout and holds only its
 * control busy, its refusal, which offers the same start again, the notice
 * for a deployment with no billing, above Upgrade, which waits disabled, the
 * step in the desktop app's window, whose Upgrade leads to that step once the
 * plan reads Team, and the Checkout landing that it leads to in a browser
 * tab, where Billing confirms the plan over the form that offered it, or in
 * the form's place, and whose ways out return to that form.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { parse } from "parse5";
import type { DefaultTreeAdapterMap } from "parse5";

import { billing, causes, failureReference } from "../fixtures/product-states";
import { visibilityLines } from "../fixtures/project-visibility";

import type { Viewport } from "./catalogue-paths";
import {
  attribute,
  byClass,
  childElements,
  elements,
  label,
} from "./design-site-test-helpers";
import {
  actions,
  busyActions,
  destination,
  drawnPage,
  links,
  only,
  pendingLabels,
} from "./drawn-page";
import type { DrawnPage } from "./drawn-page";
import {
  choice,
  createProject,
  privateChosen,
  upgradeLandings,
} from "./visibility-reads";

type Element = DefaultTreeAdapterMap["element"];

const viewports: readonly Viewport[] = ["desktop", "mobile"];

/** The element right after one element, among its parent's elements. */
function nextElement(node: Element): Element | undefined {
  const parent = node.parentNode;
  if (!parent || !("tagName" in parent)) return undefined;
  const siblings = childElements(parent);
  return siblings[siblings.indexOf(node) + 1];
}

/** Every link on the page, as its text and where it leads. */
function pageLinks(page: DrawnPage): [string, string][] {
  return elements(page.main, (element) => element.tagName === "a").map(
    (link) => [
      label(link),
      attribute(link, "data-mokly-link") ?? attribute(link, "href") ?? "",
    ],
  );
}

test("Upgrade's write and its refusal keep the form, the choice and the plan's gate", () => {
  for (const viewport of viewports)
    for (const { form, landing } of upgradeLandings) {
      for (const id of [form + "/opening", form + "/refused"]) {
        const where = id + " " + viewport;
        const page = drawnPage(id, viewport);
        // The write is Upgrade's alone, so the choice stays as the owner left
        // it, and the plan still keeps Create project disabled.
        assert.deepEqual(
          choice(page, where),
          {
            name: "Visibility",
            options: privateChosen,
            disabled: false,
            line: visibilityLines.private,
          },
          where,
        );
        assert.ok(page.html.includes(billing.copy.privateVisibility), where);
        assert.deepEqual(
          createProject(page, where),
          { disabled: true, links: 0 },
          where,
        );
        assert.deepEqual(links(page, "Upgrade"), [], where);
      }
      // While the start runs, Upgrade keeps its place with the Billing pane's
      // working word and leads nowhere, and screen readers hear the operation.
      const opening = drawnPage(form + "/opening", viewport);
      const where = form + "/opening " + viewport;
      assert.deepEqual(busyActions(opening), ["Opening…"], where);
      assert.deepEqual(links(opening, "Opening…"), [], where);
      assert.deepEqual(
        pendingLabels(opening),
        [["Opening checkout…", "screen-reader-only"]],
        where,
      );
      // Refused while Mokly was busy: the same start can succeed, so the cause
      // stands above the way back, which leads where Upgrade leads, and the
      // reference that Mokly answered with sits beneath it.
      const refused = drawnPage(form + "/refused", viewport);
      const there = form + "/refused " + viewport;
      const fragment = only(refused.main, "fo-write-failure");
      assert.deepEqual(
        elements(
          fragment,
          (element) => attribute(element, "role") === "alert",
        ).map(label),
        [causes.busy],
        there,
      );
      assert.deepEqual(
        links(refused, "Try again").map(destination),
        [landing],
        there,
      );
      assert.ok(label(fragment).includes(failureReference), there);
    }
});

test("Upgrade refused for a deployment with no billing says so in a notice, with no retry, and waits disabled", () => {
  // Both forms draw the choice through one part, so the step draws it once.
  const id = upgradeLandings[0].form + "/opens-soon";
  for (const viewport of viewports) {
    const where = id + " " + viewport;
    const page = drawnPage(id, viewport);
    // The step stays as the owner left it, and the plan still keeps Create
    // project disabled.
    assert.deepEqual(
      choice(page, where),
      {
        name: "Visibility",
        options: privateChosen,
        disabled: false,
        line: visibilityLines.private,
      },
      where,
    );
    assert.ok(page.html.includes(billing.copy.privateVisibility), where);
    assert.deepEqual(
      createProject(page, where),
      { disabled: true, links: 0 },
      where,
    );
    // Nothing failed and no retry helps, so the notice stands where a cause
    // would, directly before Upgrade, which keeps its label and waits
    // disabled, because no press can succeed, so it leads nowhere. Nothing
    // is drawn as a refusal: no fragment, no way back, no reference.
    const notice = only(page.main, "fo-notice");
    assert.deepEqual(
      [attribute(notice, "role"), label(notice)],
      ["status", billing.copy.opensSoon],
      where,
    );
    const after = nextElement(notice);
    assert.ok(after, where);
    assert.deepEqual(
      [
        label(after),
        attribute(after, "data-testid"),
        attribute(after, "aria-disabled"),
      ],
      ["Upgrade", "firna-button-secondary", "true"],
      where,
    );
    assert.deepEqual(links(page, "Upgrade"), [], where);
    assert.deepEqual(byClass(page.main, "fo-write-failure"), [], where);
    assert.deepEqual(links(page, "Try again"), [], where);
    assert.ok(!page.html.includes(failureReference), where);
  }
});

test("in the desktop app's window the step's Upgrade opens Checkout in the browser and leads to the step once the plan reads Team", () => {
  const id = "product/account/choose-repository/private/desktop";
  const upgraded = id + "/team";
  /** The page's links other than Upgrade's. */
  const others = (page: DrawnPage) =>
    pageLinks(page).filter(([name]) => name !== "Upgrade");
  for (const viewport of viewports) {
    const where = id + " " + viewport;
    const window = drawnPage(id, viewport);
    const browser = drawnPage(upgradeLandings[0].form, viewport);
    // The same step as a browser tab draws it, with the plan still waiting.
    assert.deepEqual(choice(window, where), choice(browser, where), where);
    assert.ok(window.html.includes(billing.copy.privateVisibility), where);
    assert.deepEqual(
      createProject(window, where),
      { disabled: true, links: 0 },
      where,
    );
    // Upgrade keeps its label and its place. Only its way on changes: the
    // window opens Checkout in the browser and stays on the step, which reads
    // the plan again when the window gets focus.
    assert.deepEqual(actions(window), actions(browser), where);
    assert.deepEqual(others(window), others(browser), where);
    assert.deepEqual(
      links(window, "Upgrade").map(destination),
      [upgraded],
      where,
    );
    // Once the plan reads Team, Private stays chosen, the plan line and
    // Upgrade are gone, and the window draws the step as a browser tab on Team
    // does, where Create project creates the project private.
    const there = upgraded + " " + viewport;
    const team = drawnPage(upgraded, viewport);
    const onTeam = drawnPage(
      "product/account/choose-repository/private/team",
      viewport,
    );
    assert.deepEqual(
      choice(team, there),
      {
        name: "Visibility",
        options: privateChosen,
        disabled: false,
        line: visibilityLines.private,
      },
      there,
    );
    assert.ok(!team.html.includes(billing.copy.privateVisibility), there);
    assert.equal(createProject(team, there).disabled, false, there);
    assert.deepEqual(actions(team), actions(onTeam), there);
    assert.deepEqual(pageLinks(team), pageLinks(onTeam), there);
  }
});

test("Upgrade lands on Billing confirming the plan over the form that offered it, or in its place, and its ways out return to that form", () => {
  for (const { form, title, landing: id } of upgradeLandings) {
    for (const viewport of viewports) {
      const where = id + " " + viewport;
      const page = drawnPage(id, viewport);
      // Checkout returned, so the pane confirms the plan and offers nothing to
      // press until a read reports Team: no Upgrade to Team and no prices.
      assert.deepEqual(
        pendingLabels(page),
        [[billing.copy.confirming + "…", "visible"]],
        where,
      );
      assert.ok(!page.html.includes("Upgrade to Team"), where);
      // The dialog lies over the form on a wide surface. On a compact one the
      // full-screen route lies in its place, as every pane's route does.
      assert.equal(
        byClass(parse(page.html), "fo-settings-backdrop").length,
        viewport === "desktop" ? 1 : 0,
        where,
      );
    }
    // The form beneath is the one the reader left, Private chosen and still
    // on the free plan until a read reports Team, and Close returns to it. It
    // keeps no landmark or heading of its own.
    const where = id + " desktop";
    const page = drawnPage(id, "desktop");
    const [backdrop] = byClass(parse(page.html), "fo-settings-backdrop");
    assert.ok(backdrop, where);
    assert.equal(attribute(backdrop, "aria-hidden"), "true", where);
    assert.equal(label(only(backdrop, "fo-account-heading")), title, where);
    assert.ok(label(backdrop).includes(billing.copy.privateVisibility), where);
    assert.deepEqual(
      elements(backdrop, (element) => ["main", "h1"].includes(element.tagName)),
      [],
      where,
    );
    assert.deepEqual(links(page, "Close").map(destination), [form], where);
    // A setup form names no project, so the rail has no Project section.
    assert.deepEqual(
      byClass(only(page.main, "fo-dialog-sections"), "fo-group-label").map(
        label,
      ),
      ["You", "Workspace"],
      where,
    );
    // On a compact surface the bar goes back to that same form, in place of
    // the settings index, named by the title that the form's heading shows,
    // because the Checkout record of Upgrade's press holds the form.
    const back = only(drawnPage(id, "mobile").main, "fo-layer-back");
    assert.deepEqual([label(back), destination(back)], [title, form], id);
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
