/**
 * How the Agent tab draws a write while it runs and where it reports a
 * refusal. Open pull request keeps its place, busy, while its request runs.
 * A message that the workspace's limit refuses stands inside the
 * write-failure fragment, around the composer that sent it. The sign-in
 * notice of a GitHub token that Mokly cannot use stands in place of the New
 * branch dialog's field and of each draft's composer, and over the line
 * that names the starter in another member's session.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { agentCopy } from "../fixtures/agent-copy";
import { keptMessage, sessions } from "../fixtures/agent-session";
import { failureReference } from "../fixtures/product-states";

import {
  attribute,
  childElements,
  elements,
  label,
} from "./design-site-test-helpers";
import type { Element } from "./design-site-test-helpers";
import {
  actions,
  busyControl,
  buttonsIn,
  destination,
  drawnPage,
  only,
  pendingLabels,
} from "./drawn-page";
import {
  agentBarSituations,
  agentPanelSituations,
} from "./situations/agent-panel";

/** The path of one situation of the agents panel, found by its parent and name. */
function pathOf(
  situations: readonly { path: string; name: string; parent?: string }[],
  name: string,
  parent: string,
): string {
  const path = situations.find(
    (situation) => situation.name === name && situation.parent === parent,
  )?.path;
  assert.ok(path !== undefined, parent + "/" + name);
  return path;
}

const agentPath = "product/viewer/standalone/agent";

/** Every element with the role of an alert. */
function alerts(node: Element | ReturnType<typeof drawnPage>["main"]) {
  return elements(node, (element) => attribute(element, "role") === "alert");
}

test("Open pull request keeps its place with its working word while its request runs", () => {
  const path = pathOf(
    agentPanelSituations,
    "opening",
    agentPath + "/pull-request",
  );
  const page = drawnPage(path);
  const branch = only(page.main, "mbk-agent-branch");
  const busy = busyControl(page, path);
  assert.deepEqual(buttonsIn(branch), [busy]);
  assert.equal(label(busy), agentCopy.openingPullRequest.label);
  // A busy control refuses the press, so it leads nowhere while it works.
  assert.equal(destination(busy), undefined);
  // A screen reader hears the operation, which the pending name ends with
  // an ellipsis.
  assert.deepEqual(pendingLabels(page), [
    [agentCopy.openingPullRequest.busy + "…", "screen-reader-only"],
  ]);
  assert.deepEqual(alerts(page.main), []);
});

test("a message refused at the workspace's limit draws its cause above the composer and Details beneath it", () => {
  const path = pathOf(agentPanelSituations, "limit", agentPath + "/paused");
  const page = drawnPage(path);
  const fragment = only(page.main, "fo-write-failure");
  const [cause, ...more] = alerts(page.main);
  assert.ok(cause);
  assert.equal(more.length, 0);
  assert.equal(label(cause), agentCopy.limit.cause);
  // The cause, the composer and Details, in order, and the rows that the
  // cause counts above the fragment, so that nothing parts the cause from
  // the composer.
  const order = childElements(fragment);
  const composer = only(fragment, "mbk-agent-composer-box");
  const details = only(fragment, "fo-error-details");
  assert.deepEqual(order, [cause, composer, details]);
  // The package's refusal frame holds the rows above its slot, and the slot
  // holds the fragment alone, in the cloud's class of a refused send.
  const own = only(page.main, "fo-agent-send-failure");
  assert.deepEqual(childElements(own), [fragment]);
  const slot = own.parentNode as Element;
  assert.deepEqual(childElements(slot), [own]);
  const refusal = slot.parentNode as Element;
  const rows = childElements(refusal);
  assert.deepEqual(
    rows.map((part) =>
      part === slot
        ? "fragment"
        : attribute(part, "aria-label") === agentCopy.limit.rows
          ? "rows"
          : "other",
    ),
    ["rows", "fragment"],
  );
  assert.ok(label(details).includes(failureReference));
  assert.ok(label(composer).includes(keptMessage));
  // Send reads Try again, because the same send passes once a turn ends.
  assert.deepEqual(
    buttonsIn(composer)
      .map((button) => attribute(button, "aria-label") ?? label(button))
      .filter(
        (name) =>
          name === agentCopy.composer.retry || name === agentCopy.composer.send,
      ),
    [agentCopy.composer.retry],
  );
});

/** Where each offer of Sign in with GitHub on a page leads. */
function signInOffers(
  page: ReturnType<typeof drawnPage>,
): (string | undefined)[] {
  return elements(
    page.main,
    (element) =>
      /^firna-button-[a-z]+$/.test(attribute(element, "data-testid") ?? "") &&
      label(element) === agentCopy.github.action,
  ).map(destination);
}

test("in another member's session, the sign-in notice stands over the line that names the starter", () => {
  const path = pathOf(agentPanelSituations, "reader", agentPath + "/sign-in");
  const page = drawnPage(path);
  const notice = only(page.main, "mbk-agent-notice");
  const line = only(page.main, "mbk-agent-aside");
  assert.equal(label(line), agentCopy.runs(sessions.dark.starter));
  assert.equal(notice.parentNode, line.parentNode);
  const order = childElements(line.parentNode as Element);
  assert.ok(order.indexOf(notice) < order.indexOf(line));
  assert.deepEqual(signInOffers(page), ["product/account/sign-in"]);
  assert.deepEqual(
    actions(page).filter(([, name]) => name === agentCopy.openPullRequest),
    [],
  );
});

test("each draft draws the sign-in notice in place of its composer, with no Open pull request", () => {
  for (const path of [
    pathOf(agentPanelSituations, "sign-in", agentPath + "/draft"),
    pathOf(agentPanelSituations, "default-branch", agentPath + "/sign-in"),
  ]) {
    const page = drawnPage(path);
    assert.deepEqual(signInOffers(page), ["product/account/sign-in"], path);
    assert.deepEqual(byLabel(page, "mkc-agent-message-label"), [], path);
    assert.deepEqual(byClassName(page, "mbk-agent-aside"), [], path);
    assert.deepEqual(
      actions(page).filter(([, name]) => name === agentCopy.openPullRequest),
      [],
      path,
    );
  }
});

test("the New branch dialog draws the sign-in notice in place of its field and its foot", () => {
  const path = pathOf(agentBarSituations, "sign-in", agentPath + "/new-branch");
  const page = drawnPage(path);
  assert.deepEqual(signInOffers(page), ["product/account/sign-in"]);
  assert.deepEqual(byLabel(page, "mkc-new-branch-message-label"), []);
  assert.deepEqual(
    actions(page).filter(([, name]) => name === "Create"),
    [],
  );
});

/** The drawn fields that one label names. */
function byLabel(page: ReturnType<typeof drawnPage>, id: string): Element[] {
  return elements(
    page.main,
    (element) => attribute(element, "aria-labelledby") === id,
  );
}

/** Every element of one class on a page. */
function byClassName(
  page: ReturnType<typeof drawnPage>,
  name: string,
): Element[] {
  return elements(page.main, (element) =>
    (attribute(element, "class") ?? "").split(/\s+/).includes(name),
  );
}
