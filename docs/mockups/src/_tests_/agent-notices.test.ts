/**
 * Who gets which way on from a notice of the agents panel. At a spent
 * overage limit, an owner also gets Open billing, and a member who is not an
 * owner gets Connect Claude alone. After a turn that skipped a refused login,
 * the line over the composer names that login, and only the line of the
 * starter's own login offers Replace. A refused Open pull request stands
 * around the branch line, with its own cause above it, and only a refused
 * sign-in offers Sign in with GitHub.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { agentCopy } from "../fixtures/agent-copy";
import { agentBranch } from "../fixtures/agent-session";
import { creditCopy } from "../fixtures/agent-usage";
import { causes, failureReference } from "../fixtures/product-states";
import { agentPanes } from "../screens/product/settings/agents-pane";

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
import { agentLimitSituations } from "./situations/agent-limits";
import { agentLoginSituations } from "./situations/agent-logins";
import { agentPanelSituations } from "./situations/agent-panel";

test("at a spent overage limit, an owner also gets Open billing", () => {
  const limit = agentLimitSituations.find(
    (situation) => situation.name === "limit",
  )?.path;
  const reader = agentLimitSituations.find(
    (situation) => "parent" in situation && situation.parent === limit,
  )?.path;
  assert.ok(limit !== undefined && reader !== undefined);
  const notice = (path: string) =>
    actions(drawnPage(path)).filter(
      ([, name]) => name === "Connect Claude" || name === "Open billing",
    );
  assert.deepEqual(notice(limit), [
    ["primary", "Connect Claude"],
    ["secondary", "Open billing"],
  ]);
  assert.deepEqual(notice(reader), [["primary", "Connect Claude"]]);
});

/** The turn that skipped the starter's own refused login. */
const skippedOwn = agentPanelSituations.find(
  (situation) => situation.name === "refused",
)?.path;

/** Its variant, whose turn skipped the workspace's refused login. */
const skippedWorkspace = agentPanelSituations.find(
  (situation) => "parent" in situation && situation.parent === skippedOwn,
)?.path;

/** The starter's refused login in his own Agents pane. */
const refusedPane = agentLoginSituations.find(
  (situation) =>
    situation.screen === agentPanes.personal.id && situation.name === "refused",
)?.path;

/** Whether an element carries one class. */
function hasClass(element: Element, name: string): boolean {
  return (attribute(element, "class") ?? "").split(/\s+/).includes(name);
}

/** The words of a line over the composer, such as those that name a login. */
function named(line: Element): string {
  return label(only(line, "mbk-agent-line-text"));
}

/** The one line over the composer that names a skipped login. */
function skippedLine(page: DrawnPage): Element {
  const skipped = Object.values(agentCopy.skipped.login);
  const [line, ...more] = byClass(page.main, "mbk-agent-line").filter((line) =>
    skipped.includes(named(line)),
  );
  assert.ok(line, "no line of a skipped login");
  assert.equal(more.length, 0, "more than one line of a skipped login");
  return line;
}

test("the line of a turn that skipped the starter's own login names it, with Replace to his refused pane", () => {
  assert.ok(skippedOwn !== undefined && refusedPane !== undefined);
  const line = skippedLine(drawnPage(skippedOwn));
  assert.equal(named(line), agentCopy.skipped.login.personal);
  assert.deepEqual(
    buttonsIn(line).map((control) => [label(control), destination(control)]),
    [[agentCopy.skipped.action, refusedPane]],
  );
});

test("the line of a turn that skipped the workspace's login names it, with no Replace, over the credit line", () => {
  assert.ok(skippedWorkspace !== undefined);
  const page = drawnPage(skippedWorkspace);
  const line = skippedLine(page);
  assert.equal(named(line), agentCopy.skipped.login.workspace);
  assert.deepEqual(buttonsIn(line).map(label), []);
  assert.deepEqual(
    byClass(page.main, "mbk-agent-line").map((element) =>
      element === line ? "skipped login" : named(element),
    ),
    ["skipped login", creditCopy.inUse],
  );
});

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
