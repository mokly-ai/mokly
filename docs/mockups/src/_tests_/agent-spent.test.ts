/**
 * The agents panel while a Team workspace gets no new sandbox time, and the
 * turns that Mokly stops when the session minutes or the Mokly credits run
 * out. The Team spent notice names the day on which the billing period
 * renews: an owner gets Open billing, which opens Billing at the pool at its
 * limit, and every other starter reads the sentence that asks an owner. The
 * notice stands before any send in the draft tab and in the New thread
 * box, where no message field is drawn. A stopped turn's log says why
 * Mokly stopped it. After spent minutes the composer's place holds the spent
 * notice. After spent credits the composer stays under the credit line of
 * used-up credits, as it does under a finished turn.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  attribute,
  byClass,
  elements,
  label,
} from "./design-site-test-helpers";
import {
  buttonsIn,
  destination,
  drawnLayer,
  drawnPage,
  only,
} from "./drawn-page";
import { agentLimitSituations } from "./situations/agent-limits";
import { agentLoginSituations } from "./situations/agent-logins";

const agent = "app/viewer/branch/agent";

/** The Team spent notice for an owner, and its reader variant. */
const teamSpent = agentLimitSituations.find(
  (situation) => situation.name === "team-spent",
)?.path;
const teamSpentReader = agentLimitSituations.find(
  (situation) => "parent" in situation && situation.parent === teamSpent,
)?.path;

/** Billing at the pool, at its limit, where an owner raises the limit. */
const billingAtLimit = agentLoginSituations.find(
  (situation) =>
    "parent" in situation &&
    situation.parent === "app/settings/billing/overage" &&
    situation.name === "limit",
)?.path;

const spentTitle = "Sessions resume on 15 Oct";
const spentDetail = "This workspace used its 3,600 session minutes.";

/**
 * The one notice of a drawing: its title, its detail and each action with
 * its tone and the drawing it leads to, with the drawing's message fields and log notes.
 */
function notice(path: string) {
  const page = drawnLayer(path);
  const block = only(page.main, "mbk-agent-notice");
  const text = (name: string) => byClass(block, name).map(label);
  return {
    title: text("mbk-agent-notice-title"),
    detail: text("mbk-agent-notice-detail"),
    actions: buttonsIn(block).map((button) => [
      (attribute(button, "data-testid") ?? "").replace("firna-button-", ""),
      label(button),
      destination(button) ?? "",
    ]),
    fields: elements(page.main, (element) => element.tagName === "textarea")
      .length,
    notes: byClass(page.main, "mbk-agent-note").map(label),
  };
}

test("on spent Team minutes, an owner opens Billing at the pool, and a member reads the sentence that asks an owner", () => {
  assert.ok(teamSpent !== undefined && teamSpentReader !== undefined);
  assert.ok(billingAtLimit !== undefined);
  assert.deepEqual(notice(teamSpent), {
    title: [spentTitle],
    detail: [spentDetail],
    actions: [["primary", "Open billing", billingAtLimit]],
    fields: 0,
    notes: [],
  });
  assert.deepEqual(notice(teamSpentReader), {
    title: [spentTitle],
    detail: [spentDetail + " Ask an owner to raise the overage limit."],
    actions: [],
    fields: 0,
    notes: [],
  });
});

test("the spent notice stands in place of the message field in a draft tab and in the New thread box", () => {
  assert.ok(billingAtLimit !== undefined);
  // The box's filled action is Create thread, which a title alone allows.
  for (const [path, tone] of [
    [agent + "/draft/spent", "primary"],
    ["app/viewer/threads/new/failed/spent", "secondary"],
  ] as const)
    assert.deepEqual(
      notice(path),
      {
        title: [spentTitle],
        detail: [spentDetail],
        actions: [[tone, "Open billing", billingAtLimit]],
        fields: 0,
        notes: [],
      },
      path,
    );
});

test("a turn that Mokly stopped at spent minutes says why, and the spent notice takes the composer's place", () => {
  assert.ok(billingAtLimit !== undefined);
  assert.deepEqual(notice(agent + "/stopped/minutes"), {
    title: [spentTitle],
    detail: [spentDetail],
    actions: [["primary", "Open billing", billingAtLimit]],
    fields: 0,
    notes: ["This turn stopped when the session minutes ran out."],
  });
});

/**
 * The lines over a drawing's composer, each with its tone, and the drawing's
 * notices, message fields and log notes.
 */
function underLog(path: string) {
  const page = drawnPage(path);
  return {
    lines: byClass(page.main, "mbk-agent-line").map((line) => [
      attribute(line, "data-tone") ?? "",
      label(only(line, "mbk-agent-line-text")),
    ]),
    notices: byClass(page.main, "mbk-agent-notice").length,
    fields: elements(page.main, (element) => element.tagName === "textarea")
      .length,
    notes: byClass(page.main, "mbk-agent-note").map(label),
  };
}

test("once the Mokly credits are used up after a turn on them, the composer stays under the credit line in the warning ink", () => {
  const line = [["warning", "Mokly credits are used up until 15 Oct"]];
  assert.deepEqual(underLog(agent + "/credits/used-up"), {
    lines: line,
    notices: 0,
    fields: 1,
    notes: [],
  });
  assert.deepEqual(underLog(agent + "/stopped/credits"), {
    lines: line,
    notices: 0,
    fields: 1,
    notes: ["This turn stopped when the Mokly credits ran out."],
  });
});
