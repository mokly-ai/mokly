/**
 * How the Agent tab and the New thread box draw a write while it runs
 * and where they report a refusal. Open pull request and Create thread keep
 * their place, busy, while their request runs. A refusal at the workspace's
 * limit stands in the write-failure fragment, around the composer that sent
 * the message. The sign-in notice stands in place of the box's fields and of
 * a draft's composer, and over the line that names another starter.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { agentCopy } from "../fixtures/agent-copy";
import { keptMessage, sessions } from "../fixtures/agent-session";
import { failureReference } from "../fixtures/product-states";
import { pricingPrompt, threadCopy } from "../fixtures/threads";

import {
  attribute,
  childElements,
  elements,
  label,
  textContent,
} from "./design-site-test-helpers";
import type { Element } from "./design-site-test-helpers";
import {
  actions,
  busyControl,
  buttonsIn,
  controlStates,
  destination,
  drawnLayer,
  drawnPage,
  only,
  pendingLabels,
} from "./drawn-page";
import { agentPanelSituations } from "./situations/agent-panel";
import { viewerThreadsSituations } from "./situations/viewer-threads";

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

const agentPath = "app/viewer/branch/agent";
const boxPath = "app/viewer/threads/new";

/** Every element with the role of an alert. */
function alerts(node: Element | ReturnType<typeof drawnPage>["main"]) {
  return elements(node, (element) => attribute(element, "role") === "alert");
}

/**
 * Each write of the agents panel that a drawing shows while it runs: the
 * part that holds its control, the controls of that part in order, the busy
 * one as `busy`, its working word, the operation that a
 * screen reader hears, and the field of its form with the text that it
 * keeps and whether a running write disables it. Open pull request leaves
 * the composer's field alone, and Create thread keeps the box's message,
 * disabled, while it sends it.
 */
const busyWrites = [
  {
    path: pathOf(agentPanelSituations, "opening", agentPath + "/pull-request"),
    place: "mbk-agent-branch",
    controls: ["busy"],
    working: agentCopy.openingPullRequest.label,
    heard: agentCopy.openingPullRequest.busy,
    field: "mkc-agent-message-label",
    kept: "",
    disabled: false,
  },
  {
    path: pathOf(viewerThreadsSituations, "creating", boxPath),
    place: "mbk-agent-composer-foot",
    controls: [
      agentCopy.composer.attach,
      agentCopy.composer.modelName,
      threadCopy.box.start("main"),
      "busy",
    ],
    working: threadCopy.box.creating,
    heard: threadCopy.box.creatingHeard,
    field: "mkc-new-thread-message-label",
    kept: pricingPrompt,
    disabled: true,
  },
] as const;

// Catches a busy control drawn as a new block or a status line beside it,
// one that still leads to the drawing of its answer, or a running write
// that empties the field that it sends.
test("Open pull request and Create thread keep their place with their working word while their write runs", () => {
  for (const write of busyWrites) {
    const page = drawnLayer(write.path);
    const place = only(page.main, write.place);
    const busy = busyControl(page, write.path);
    assert.deepEqual(
      buttonsIn(place).map((button) =>
        button === busy ? "busy" : (attribute(button, "aria-label") ?? ""),
      ),
      write.controls,
      write.path,
    );
    assert.equal(label(busy), write.working, write.path);
    // A busy control refuses the press, so it leads nowhere while it works.
    assert.equal(destination(busy), undefined, write.path);
    // A screen reader hears the operation, which the pending name ends with
    // an ellipsis.
    assert.deepEqual(
      pendingLabels(page),
      [[write.heard + "…", "screen-reader-only"]],
      write.path,
    );
    assert.deepEqual(alerts(page.main), [], write.path);
    const fields = byLabel(page, write.field);
    assert.deepEqual(fields.map(textContent), [write.kept], write.path);
    assert.deepEqual(
      fields.map((field) => attribute(field, "aria-disabled") === "true"),
      [write.disabled],
      write.path,
    );
  }
});

/**
 * Each composer that a start or a message refused at the workspace's limit
 * stands in: the Agent tab's, which keeps Cal's next message and whose Send
 * reads Try again, and the New thread box's message and foot, which keep
 * his first message and whose Create thread reads Try again.
 */
const limitRefusals = [
  {
    path: pathOf(agentPanelSituations, "limit", agentPath + "/paused"),
    composer: "mbk-agent-composer-box",
    kept: keptMessage,
    send: [agentCopy.composer.send, agentCopy.composer.retry],
  },
  {
    path: pathOf(viewerThreadsSituations, "limit", boxPath + "/failed"),
    composer: "mbk-agent-composer-plain",
    kept: pricingPrompt,
    send: [threadCopy.box.create, threadCopy.retry],
  },
] as const;

// Catches a cause drawn under the composer or parted from it by the rows,
// a send control that keeps its label though the same send can pass, and a
// refusal that drops the message or its Details.
test("a message or a start refused at the workspace's limit draws its cause above the composer and Details beneath it", () => {
  for (const refused of limitRefusals) {
    const where = refused.path;
    const page = drawnLayer(where);
    const fragment = only(page.main, "fo-write-failure");
    const [cause, ...more] = alerts(page.main);
    assert.ok(cause, where);
    assert.equal(more.length, 0, where);
    assert.equal(label(cause), agentCopy.limit.cause, where);
    // The cause, the composer and Details, in order, and the rows that the
    // cause counts above the fragment, so that nothing parts the cause from
    // the composer.
    const order = childElements(fragment);
    const composer = only(fragment, refused.composer);
    const details = only(fragment, "fo-error-details");
    assert.deepEqual(order, [cause, composer, details], where);
    // The package's refusal frame holds the rows above its slot, and the
    // slot holds the fragment alone, in the cloud's class of a refused send.
    const own = only(page.main, "fo-agent-send-failure");
    assert.deepEqual(childElements(own), [fragment], where);
    const slot = own.parentNode as Element;
    assert.deepEqual(childElements(slot), [own], where);
    const refusal = slot.parentNode as Element;
    assert.deepEqual(
      childElements(refusal).map((part) =>
        part === slot
          ? "fragment"
          : attribute(part, "aria-label") === agentCopy.limit.rows
            ? "rows"
            : "other",
      ),
      ["rows", "fragment"],
      where,
    );
    assert.ok(label(details).includes(failureReference), where);
    assert.ok(label(composer).includes(refused.kept), where);
    // The send control reads Try again, because the same send passes once a
    // turn ends.
    const [resting, retry] = refused.send;
    assert.deepEqual(
      buttonsIn(composer)
        .map((button) => attribute(button, "aria-label") ?? label(button))
        .filter((name) => name === retry || name === resting),
      [retry],
      where,
    );
  }
});

/**
 * Each drawing whose composer's Send follows its field, with what Send reads
 * and whether it waits disabled: a thread with no message yet, the start
 * and a diff's read beside a blank field, and the limit refusal, whose Try
 * again sends the kept message.
 */
const sendStates = [
  ["app/viewer/threads/started", agentCopy.composer.send, true],
  [agentPath + "/loading", agentCopy.composer.send, true],
  [agentPath + "/diff/reading", agentCopy.composer.send, true],
  [limitRefusals[0].path, agentCopy.composer.retry, false],
] as const;

// Catches a Send drawn enabled beside a blank field, which the app disables.
test("the Agent tab's Send waits disabled beside a blank field and stays enabled as Try again", () => {
  for (const [path, send, disabled] of sendStates) {
    const foot = only(drawnPage(path).main, "mbk-agent-composer-foot");
    const states = controlStates(foot).filter(([label]) => label === send);
    assert.deepEqual(states, [[send, disabled]], path);
  }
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
  assert.deepEqual(signInOffers(page), ["app/account/sign-in"]);
  assert.deepEqual(
    actions(page).filter(([, name]) => name === agentCopy.openPullRequest),
    [],
  );
});

test("a draft draws the sign-in notice in place of its composer, with no Open pull request", () => {
  for (const path of [
    pathOf(agentPanelSituations, "sign-in", agentPath + "/draft"),
  ]) {
    const page = drawnPage(path);
    assert.deepEqual(signInOffers(page), ["app/account/sign-in"], path);
    assert.deepEqual(byLabel(page, "mkc-agent-message-label"), [], path);
    assert.deepEqual(byClassName(page, "mbk-agent-aside"), [], path);
    assert.deepEqual(
      actions(page).filter(([, name]) => name === agentCopy.openPullRequest),
      [],
      path,
    );
  }
});

test("the New thread box draws the sign-in notice in place of its fields and its foot", () => {
  const path = pathOf(viewerThreadsSituations, "sign-in", boxPath + "/failed");
  const page = drawnLayer(path);
  assert.deepEqual(signInOffers(page), ["app/account/sign-in"]);
  assert.deepEqual(byLabel(page, "mkc-new-thread-message-label"), []);
  assert.deepEqual(
    actions(page).filter(([, name]) => name === threadCopy.box.create),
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
