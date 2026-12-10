/**
 * The refusals that stand around the Agent tab's head, by the Write failure
 * rule: a refused Open pull request around the branch line, with its own
 * cause above it, of which only a refused sign-in offers Sign in with
 * GitHub, and a refused hide around the tab row, which keeps its tabs and
 * the ×.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { agentCopy } from "../fixtures/agent-copy";
import { agentBranch, sessions } from "../fixtures/agent-session";
import { causes, failureReference } from "../fixtures/product-states";

import {
  attribute,
  byClass,
  childElements,
  elements,
  label,
} from "./design-site-test-helpers";
import type { Element } from "./design-site-test-helpers";
import {
  actions,
  buttonsIn,
  destination,
  drawnPage,
  links,
  only,
} from "./drawn-page";
import type { DrawnPage } from "./drawn-page";
import { agentPanelSituations } from "./situations/agent-panel";

/** Whether an element carries one class. */
function hasClass(element: Element, name: string): boolean {
  return (attribute(element, "class") ?? "").split(/\s+/).includes(name);
}

/** The drawing of the opened pull request, whose folder holds the refusals. */
const pullRequest = agentPanelSituations.find(
  (situation) => situation.name === "pull-request",
)?.path;

/** The drawing of a GitHub token that Mokly cannot use. */
const tokenUnusable = agentPanelSituations.find(
  (situation) => situation.name === "sign-in" && "sibling" in situation,
)?.path;

/** Where Sign in with GitHub leads. */
const signInPage = "product/account/sign-in";

const refusedCopy = agentCopy.pullRequestRefused;

/**
 * Each refusal of Open pull request, by its drawing's name: the cause above
 * the branch line, what Open pull request reads, and whether the refusal
 * goes through the write-failure fragment. A refused sign-in takes the
 * link exception: its cause offers the link and it draws no Details.
 */
const refusals = [
  [
    "sign-in",
    refusedCopy.signIn.link + refusedCopy.signIn.after,
    agentCopy.openPullRequest,
    false,
  ],
  ["no-commits", refusedCopy.noCommits, agentCopy.openPullRequest, true],
  [
    "start-branch-missing",
    refusedCopy.startBranchMissing,
    agentCopy.openPullRequest,
    true,
  ],
  ["no-access", causes.permission, agentCopy.openPullRequest, true],
  ["failed", causes.busy, agentCopy.openPullRequestAgain, true],
] as const;

/**
 * Where each offer of Sign in with GitHub on a page leads: every link and
 * every control with that name, once each, since a control that navigates
 * is a link too.
 */
function signInOffers(page: DrawnPage): (string | undefined)[] {
  return elements(
    page.main,
    (element) =>
      (element.tagName === "a" ||
        /^firna-button-[a-z]+$/.test(
          attribute(element, "data-testid") ?? "",
        )) &&
      label(element) === agentCopy.github.action,
  ).map(destination);
}

test("each refusal of Open pull request draws its cause directly above the branch line, which still offers the press", () => {
  assert.ok(pullRequest !== undefined);
  // The folder also holds the press while its request runs, which
  // `agent-writes.test.ts` checks.
  const drawn = agentPanelSituations.filter(
    (situation) =>
      "parent" in situation &&
      situation.parent === pullRequest &&
      situation.name !== "opening",
  );
  assert.deepEqual(
    drawn.map((situation) => situation.name),
    refusals.map(([name]) => name),
  );
  for (const [name, words, press, fragment] of refusals) {
    const path = drawn.find((situation) => situation.name === name)?.path;
    assert.ok(path !== undefined, name);
    const page = drawnPage(path);
    const [cause, ...more] = elements(
      page.main,
      (element) => attribute(element, "role") === "alert",
    );
    assert.ok(cause, path + " draws no cause");
    assert.equal(more.length, 0, path + " draws more than one cause");
    assert.equal(label(cause), words, path);
    const branch = only(page.main, "mbk-agent-branch");
    const parent = cause.parentNode;
    assert.ok(parent !== null && "tagName" in parent, path);
    const order = childElements(parent);
    assert.equal(order[order.indexOf(cause) + 1], branch, path);
    assert.deepEqual(buttonsIn(branch).map(label), [press], path);
    assert.deepEqual(
      signInOffers(page),
      name === "sign-in" ? [signInPage] : [],
      path,
    );
    // Each refusal stands in the fragment's frame, in the cloud's class of
    // a refusal in the tab's head. The fragment draws Details with the
    // reference directly beneath the branch line; the link exception, which
    // takes the same shape, draws none.
    const frame = only(page.main, "fo-write-failure");
    assert.equal(parent, frame, path);
    assert.equal(
      frame.parentNode !== null &&
        "tagName" in frame.parentNode &&
        hasClass(frame.parentNode, "fo-agent-head-failure"),
      true,
      path,
    );
    const beneath = order[order.indexOf(branch) + 1];
    assert.equal(
      beneath !== undefined && hasClass(beneath, "fo-error-details"),
      fragment,
      path,
    );
    assert.deepEqual(
      byClass(page.main, "fo-error-details").map((details) =>
        label(details).includes(failureReference),
      ),
      fragment ? [true] : [],
      path,
    );
  }
});

test("the opened pull request draws its link and no cause, and an unusable token offers no Open pull request", () => {
  assert.ok(pullRequest !== undefined && tokenUnusable !== undefined);
  const opened = drawnPage(pullRequest);
  assert.equal(
    links(opened, agentCopy.pullRequest(agentBranch.pullRequest.number)).length,
    1,
  );
  assert.deepEqual(
    elements(opened.main, (element) => attribute(element, "role") === "alert"),
    [],
  );
  const unusable = drawnPage(tokenUnusable);
  assert.deepEqual(
    actions(unusable).filter(([, name]) => name === agentCopy.openPullRequest),
    [],
  );
  assert.deepEqual(signInOffers(unusable), [signInPage]);
});

/** The session history's drawing, whose variant draws the refused hide. */
const history = agentPanelSituations.find(
  (situation) => situation.name === "history",
)?.path;

// Catches a refused hide drawn as a notice in the composer's place or under
// the branch line, a row that drops the tab whose hide Mokly refused, and an
// × that loses its glyph's name to a Try again that the row has no place for.
test("a refused hide draws the busy cause directly above the tab row, which keeps its tabs and the ×, and Details beneath it", () => {
  const path = agentPanelSituations.find(
    (situation) =>
      situation.name === "refused" &&
      "parent" in situation &&
      situation.parent === history,
  )?.path;
  assert.ok(path !== undefined);
  const page = drawnPage(path);
  const [cause, ...more] = elements(
    page.main,
    (element) => attribute(element, "role") === "alert",
  );
  assert.ok(cause, "no cause");
  assert.equal(more.length, 0, "more than one cause");
  assert.equal(label(cause), causes.busy);
  // The fragment holds the cause, the row and Details in order, in the
  // cloud's class of a refusal in the tab's head, and the branch line
  // follows it.
  const frame = only(page.main, "fo-write-failure");
  const row = only(page.main, "mbk-agent-tabs");
  const details = only(page.main, "fo-error-details");
  assert.deepEqual(childElements(frame), [cause, row, details]);
  assert.ok(label(details).includes(failureReference));
  const own = frame.parentNode as Element;
  assert.ok(hasClass(own, "fo-agent-head-failure"));
  const head = childElements(own.parentNode as Element);
  assert.ok(hasClass(head[head.indexOf(own) + 1], "mbk-agent-branch"));
  assert.deepEqual(byClass(row, "mbk-agent-tab-title").map(label), [
    sessions.wider.title,
    sessions.dark.title,
  ]);
  assert.ok(
    buttonsIn(row).some(
      (button) =>
        attribute(button, "aria-label") ===
        agentCopy.close(sessions.wider.title),
    ),
  );
});
