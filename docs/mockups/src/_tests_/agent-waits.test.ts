/**
 * The reads of the Agent tab and of the New branch dialog, while they run
 * and after they failed. Each read draws the layout that it waits for, as
 * the Wait composition in `folio-chrome.md` defines: the waiting region sets
 * `aria-busy`, the read is named once, in the part that takes the name as
 * its own text or for screen readers only, each part whose content the
 * answer supplies draws its placeholder form, and no value of the answer
 * shows. A failed read stands where the wait stood, announced as an alert,
 * with Try again.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { agentCopy, newBranchCopy } from "../fixtures/agent-copy";
import { agentBranch, startBranches } from "../fixtures/agent-session";
import { sample } from "../fixtures/product";
import { failureReference } from "../fixtures/product-states";

import {
  alerts,
  bareBody,
  create,
  messageField,
  pathOf,
} from "./agent-waits-page";
import type { Viewport } from "./catalogue-paths";
import {
  attribute,
  byClass,
  childElements,
  elements,
  label,
} from "./design-site-test-helpers";
import {
  buttonsIn,
  destination,
  drawnPage,
  only,
  pendingLabels,
  waitRegion,
} from "./drawn-page";
import {
  agentBarSituations,
  agentPanelSituations,
} from "./situations/agent-panel";

const viewports: readonly Viewport[] = ["desktop", "mobile"];

const agentPath = "product/viewer/standalone/agent";

const tabReading = pathOf(agentPanelSituations, "reading", agentPath);
const tabFailed = pathOf(agentPanelSituations, "unreadable", agentPath);
const dialogReading = pathOf(
  agentBarSituations,
  "reading",
  agentPath + "/new-branch",
);
const listSearch = pathOf(agentBarSituations, "search", dialogReading);
const listFailed = pathOf(agentBarSituations, "failed", dialogReading);

// Catches a tab that guesses an agent branch's tab row, branch line or
// composer while it reads, a second name of the read for screen readers,
// and the running glyph left in the tile in place of its placeholder.
test("while the Agent tab reads the branch, its body is the waiting region around its state part, which names the read once", () => {
  for (const viewport of viewports) {
    const where = tabReading + " " + viewport;
    const page = drawnPage(tabReading, viewport);
    const body = bareBody(page, where);
    const region = waitRegion(page, where);
    assert.deepEqual(childElements(body), [region], where);
    // The state part's title is the read's name, and the region draws none
    // of its own.
    assert.deepEqual(pendingLabels(page), [], where);
    assert.equal(
      label(only(region, "mbk-agent-state-title")),
      agentCopy.reading,
      where,
    );
    assert.equal(label(body), agentCopy.reading, where);
    const glyph = only(region, "mbk-agent-state-glyph");
    assert.equal(childElements(glyph).length, 1, where);
    assert.deepEqual(
      elements(glyph, (element) => element.tagName === "svg"),
      [],
      where,
    );
    assert.deepEqual(buttonsIn(body), [], where);
  }
});

// Catches a failed read drawn under a head that guesses the branch, a Try
// again that leads nowhere, and a failure that drops its reference.
test("the Agent tab's failed read stands in its body as an alert, with Try again and Details", () => {
  for (const viewport of viewports) {
    const where = tabFailed + " " + viewport;
    const page = drawnPage(tabFailed, viewport);
    const body = bareBody(page, where);
    assert.deepEqual(byClass(page.main, "fo-wait"), [], where);
    const centred = only(body, "fo-agent-tab-failure");
    assert.deepEqual(childElements(body), [centred], where);
    const [failure, ...more] = alerts(centred);
    assert.ok(failure, where);
    assert.equal(more.length, 0, where);
    assert.equal(
      label(only(failure, "mbk-agent-failure-title")),
      agentCopy.readFailed,
      where,
    );
    assert.deepEqual(
      buttonsIn(failure).map((button) => [label(button), destination(button)]),
      [[agentCopy.retry, tabReading]],
      where,
    );
    assert.ok(
      label(only(failure, "fo-error-details")).includes(failureReference),
      where,
    );
  }
});

/** The paused drawing, whose stage shows the branch's newest publication. */
const paused = pathOf(agentPanelSituations, "paused", agentPath);

// Catches a read of the branch whose pill names the agent branch's newest
// publication while its stage draws the screens without the pushed edit
// that the publication holds, as the paused drawing draws them.
test("while the Agent tab reads the branch and after the read failed, the stage shows the publication that the pill names, with the session's edit", () => {
  for (const path of [paused, tabReading, tabFailed])
    for (const viewport of viewports) {
      const where = path + " " + viewport;
      const { html } = drawnPage(path, viewport);
      const pills = [
        ...html.matchAll(/class="fo-canvas-pill[^"]*" title="([^"]*)"/g),
      ].map((pill) => pill[1]);
      assert.ok(pills.length > 0, where);
      for (const pill of pills)
        assert.ok(
          pill.startsWith(agentBranch.name + ", ") &&
            pill.endsWith(", " + agentBranch.publication.sha),
          where + " " + pill,
        );
      const actions = [
        ...html.matchAll(
          /class="fo-sample-action( fo-sample-action-edited)?"/g,
        ),
      ];
      assert.ok(actions.length > 0, where);
      assert.deepEqual(
        actions.filter((action) => action[1] === undefined),
        [],
        where,
      );
    }
});

// Catches a top row that names a guessed branch while its reads run, a read
// named twice or not at all, a field pulled into the wait, which would drop
// what the reader typed, and a Create that sends before the proposed name
// and the start branch are known.
test("while the New branch dialog reads, its top row is the waiting region and Create waits disabled", () => {
  for (const viewport of viewports) {
    const where = dialogReading + " " + viewport;
    const page = drawnPage(dialogReading, viewport);
    const region = waitRegion(page, where);
    const row = only(region, "fo-new-branch-top");
    assert.deepEqual(
      pendingLabels(page),
      [[newBranchCopy.reading + "…", "screen-reader-only"]],
      where,
    );
    assert.equal(byClass(row, "fo-wait-control").length, 1, where);
    assert.equal(byClass(row, "fo-wait-text").length, 1, where);
    assert.deepEqual(buttonsIn(row), [], where);
    assert.ok(label(row).includes(sample.project), where);
    for (const value of [agentBranch.name, agentBranch.from])
      assert.ok(!label(row).includes(value), where + " shows " + value);
    const field = messageField(page, where);
    assert.deepEqual(
      elements(region, (element) => element === field),
      [],
      where,
    );
    assert.deepEqual(create(page), [[newBranchCopy.create, true]], where);
  }
});

// Catches a search pulled into the wait, which would drop its text and its
// focus, a list that keeps the rows of an earlier answer while the search
// reads, and a read named twice.
test("while a search of the Start from list reads, one placeholder row stands under the live search", () => {
  for (const viewport of viewports) {
    const where = listSearch + " " + viewport;
    const page = drawnPage(listSearch, viewport);
    const region = waitRegion(page, where);
    assert.deepEqual(
      pendingLabels(page),
      [[newBranchCopy.reading + "…", "screen-reader-only"]],
      where,
    );
    // The region holds the placeholder row alone, beside the read's name.
    const placeholder = only(region, "fo-wait-dropdown-row");
    assert.deepEqual(
      childElements(region).filter(
        (child) => !(attribute(child, "class") ?? "").includes("fo-pending"),
      ),
      [placeholder],
      where,
    );
    const list = only(page.main, "fo-new-branch-list");
    const [search, ...more] = elements(
      list,
      (element) => element.tagName === "input",
    );
    assert.ok(search, where);
    assert.equal(more.length, 0, where);
    assert.notEqual(attribute(search, "value") ?? "", "", where);
    assert.notEqual(attribute(search, "aria-disabled"), "true", where);
    assert.deepEqual(
      elements(region, (element) => element === search),
      [],
      where,
    );
    assert.deepEqual(
      elements(list, (element) => attribute(element, "role") === "option"),
      [],
      where,
    );
    for (const branch of startBranches)
      assert.ok(!label(list).includes(branch.name), where + " " + branch.name);
    messageField(page, where);
    assert.deepEqual(create(page), [[newBranchCopy.create, false]], where);
  }
});

// Catches a cause that only the active row would announce, a Try again
// drawn as a footer or checked as a chosen branch, a search that does not
// name its active row to a screen reader, a Details disclosure in a list of
// options, and a branch control that names a branch no read gave.
test("after the Start from list's read failed, the cause leads the list and Try again is its one active row", () => {
  for (const viewport of viewports) {
    const where = listFailed + " " + viewport;
    const page = drawnPage(listFailed, viewport);
    assert.deepEqual(byClass(page.main, "fo-wait"), [], where);
    assert.deepEqual(
      buttonsIn(only(page.main, "fo-new-branch-start")).map(
        (button) => attribute(button, "aria-label") ?? label(button),
      ),
      [newBranchCopy.startFrom],
      where,
    );
    const list = only(page.main, "fo-new-branch-list");
    const [cause, ...more] = alerts(list);
    assert.ok(cause, where);
    assert.equal(more.length, 0, where);
    assert.equal(label(cause), newBranchCopy.readFailed, where);
    const options = elements(
      list,
      (element) => attribute(element, "role") === "option",
    );
    assert.deepEqual(options.map(label), [newBranchCopy.retry], where);
    const [retry] = options;
    // The search is the list's combobox: it names the listbox and the
    // active row, so a screen reader on the search hears Try again.
    const [search] = elements(list, (element) => element.tagName === "input");
    const [listbox] = elements(
      list,
      (element) => attribute(element, "role") === "listbox",
    );
    assert.ok(search && listbox && attribute(retry, "id"), where);
    assert.equal(attribute(search, "role"), "combobox", where);
    assert.equal(
      attribute(search, "aria-activedescendant"),
      attribute(retry, "id"),
      where,
    );
    assert.equal(
      attribute(search, "aria-controls"),
      attribute(listbox, "id"),
      where,
    );
    // The cause stands above the row that retries it.
    const order = elements(list, () => true);
    assert.ok(order.indexOf(cause) < order.indexOf(retry), where);
    // The active row draws the ring, and no row is the chosen one.
    assert.ok(
      (attribute(retry, "style") ?? "").includes("box-shadow:inset"),
      where,
    );
    assert.equal(attribute(retry, "aria-selected"), "false", where);
    assert.deepEqual(
      elements(retry, (element) => element.tagName === "svg"),
      [],
      where,
    );
    assert.deepEqual(byClass(page.main, "fo-error-details"), [], where);
    messageField(page, where);
    assert.deepEqual(create(page), [[newBranchCopy.create, true]], where);
  }
});
