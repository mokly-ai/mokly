/**
 * The writes of the Agents panes. Remove asks its question in a modal over
 * the pane's login of one agent, Claude's or Codex's, with Remove and
 * Cancel, and names the agent and the turns that stop.
 * While Remove or Connect runs, the modal's other controls wait disabled. A
 * refused Connect gives the modal back with the pasted token in its field,
 * unmarked. A deployment without the key that seals logins says that logins
 * open soon, where they would be, with nothing to press, and the personal
 * pane keeps its Favourites section under the notice.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { favouritesCopy } from "../fixtures/agent-favourites";
import { loginCopy, pastedToken } from "../fixtures/agent-logins";
import type { LoginAgent, LoginScope } from "../fixtures/agent-logins";
import { sample } from "../fixtures/product";
import { stateScreenPath } from "../fixtures/product-states";
import { agentPanes } from "../screens/product/settings/agents-pane";
import { paneScreenPath } from "../screens/product/settings/panes";

import {
  agents,
  agentSituations,
  loginRows,
  rows,
  scopes,
  situation,
  viewports,
} from "./agent-login-pages";
import type { Viewport } from "./catalogue-paths";
import {
  attribute,
  byClass,
  elements,
  label,
} from "./design-site-test-helpers";
import type { Element } from "./design-site-test-helpers";
import {
  buttonsIn,
  destination,
  drawnPage,
  linksIn,
  only,
  sectionHeadings,
} from "./drawn-page";
import type { DrawnPage } from "./drawn-page";

/**
 * What Remove asks over each pane, which names whose login it removes and
 * the agent that it connects.
 */
const questions = {
  Claude: {
    personal: "Remove your Claude login?",
    workspace: "Remove " + sample.workspace + "’s Claude login?",
  },
  Codex: {
    personal: "Remove your Codex login?",
    workspace: "Remove " + sample.workspace + "’s Codex login?",
  },
} as const satisfies Record<LoginAgent, Record<LoginScope, string>>;

/** The modal that a drawing opened over its pane. */
function modal(page: DrawnPage): Element {
  return only(page.main, "fo-settings-modal-layer");
}

/** Each registered control of a part: its tone, its label, and if disabled. */
function controls(node: Element): [string, string, boolean][] {
  return buttonsIn(node).map((button) => [
    (attribute(button, "data-testid") ?? "").replace("firna-button-", ""),
    label(button),
    attribute(button, "aria-disabled") === "true",
  ]);
}

/** Whether each kind of login in the modal's switch is disabled. */
function kindsDisabled(node: Element): boolean[] {
  return elements(
    node,
    (element) => attribute(element, "role") === "radio",
  ).map((kind) => attribute(kind, "aria-disabled") === "true");
}

/** One field by its id: the value it holds, and if disabled or marked. */
function field(
  node: Element,
  id: string,
): [string | undefined, boolean, boolean] {
  const [input, ...more] = elements(
    node,
    (element) => element.tagName === "input" && attribute(element, "id") === id,
  );
  assert.ok(input, "no field " + id);
  assert.equal(more.length, 0, "more than one field " + id);
  return [
    attribute(input, "value"),
    attribute(input, "aria-disabled") === "true",
    attribute(input, "aria-invalid") === "true",
  ];
}

/** The pane's body: the dialog's on desktop, and the layer's on a phone. */
function paneBody(page: DrawnPage, viewport: Viewport): Element {
  return only(
    page.main,
    viewport === "desktop" ? "fo-dialog-body" : "fo-layer-body",
  );
}

test("Remove asks over the pane's login, names the agent and the turns that stop, and Cancel returns to the pane", () => {
  for (const scope of scopes)
    for (const agent of agents)
      for (const viewport of viewports) {
        const pane = agentPanes[scope].id;
        const path = situation(pane, agentSituations[agent].remove);
        const at = path + " " + viewport;
        const page = drawnPage(path, viewport);
        // The pane beneath keeps the login that the question is about.
        assert.deepEqual(rows(page), loginRows(scope), at);
        const question = modal(page);
        assert.deepEqual(
          [
            label(only(question, "fo-viewer-panel-title")),
            label(only(question, "fo-note-detail")),
          ],
          [questions[agent][scope], loginCopy.removeLine],
          at,
        );
        assert.deepEqual(
          controls(question),
          [
            ["danger", "Remove", false],
            ["quiet", "Cancel", false],
          ],
          at,
        );
        assert.deepEqual(
          linksIn(question).map(destination),
          [paneScreenPath(pane)],
          at,
        );
      }
});

test("while Remove or Connect runs, the modal's other controls wait disabled", () => {
  for (const viewport of viewports) {
    for (const scope of scopes) {
      const path = stateScreenPath(
        situation(agentPanes[scope].id, "remove"),
        "loading",
      );
      assert.deepEqual(
        controls(modal(drawnPage(path, viewport))),
        [
          ["danger", "Removing…", false],
          ["quiet", "Cancel", true],
        ],
        path + " " + viewport,
      );
    }
    const path = stateScreenPath(
      situation(agentPanes.personal.id, "connect"),
      "loading",
    );
    const at = path + " " + viewport;
    const connecting = modal(drawnPage(path, viewport));
    assert.deepEqual(
      controls(connecting),
      [
        ["quiet", "Cancel", true],
        ["primary", "Connecting…", false],
      ],
      at,
    );
    assert.deepEqual(kindsDisabled(connecting), [true, true, true], at);
    assert.deepEqual(
      field(connecting, "login-token"),
      [pastedToken, true, false],
      at,
    );
  }
});

test("a refused Connect gives the modal back with the pasted token kept and unmarked", () => {
  for (const viewport of viewports) {
    const path = stateScreenPath(
      situation(agentPanes.personal.id, "connect"),
      "error",
    );
    const at = path + " " + viewport;
    const refused = modal(drawnPage(path, viewport));
    assert.deepEqual(
      controls(refused),
      [
        ["quiet", "Cancel", false],
        ["primary", "Try again", false],
      ],
      at,
    );
    assert.deepEqual(kindsDisabled(refused), [false, false, false], at);
    assert.deepEqual(
      field(refused, "login-token"),
      [pastedToken, false, false],
      at,
    );
  }
});

test("a deployment without the login key says that logins open soon, with nothing to press", () => {
  for (const scope of scopes)
    for (const viewport of viewports) {
      const path = situation(agentPanes[scope].id, "unavailable");
      const at = path + " " + viewport;
      const page = drawnPage(path, viewport);
      const body = paneBody(page, viewport);
      assert.deepEqual(
        byClass(body, "fo-notice").map((notice) => [
          label(notice),
          attribute(notice, "role"),
        ]),
        [[loginCopy.opensSoon, "status"]],
        at,
      );
      // Nothing failed, so no Try again, and no login or Connect: the notice
      // takes the place of the whole Logins section. The personal pane keeps
      // its Favourites section under it, whose controls do not read logins.
      const favourites =
        scope === "personal" ? byClass(body, "fo-section") : [];
      const outside = buttonsIn(body).filter(
        (button) =>
          !favourites.some((section) => buttonsIn(section).includes(button)),
      );
      assert.deepEqual(rows(page), [], at);
      assert.deepEqual(outside.map(label), [], at);
      assert.deepEqual(
        sectionHeadings(body),
        scope === "personal" ? [favouritesCopy.section] : [],
        at,
      );
    }
});
