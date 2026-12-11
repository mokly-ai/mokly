/**
 * The OAuth sign-in pages of the app origin: the approval page,
 * `/oauth/authorize`, which `mokly login` opens for the Mokly CLI, and the
 * code page, `/oauth/code`, where a CLI without a browser reads its code. The
 * approval page names the account, the client and what the client asks for,
 * issues the code only after Allow, and returns a refusal through Cancel. It
 * shows no device label, because a client chooses its own.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  cliScopes,
  copyRefused,
  devices,
  exampleCode,
} from "../fixtures/api-keys";
import { onboarding } from "../fixtures/product-states";
import { accessLines } from "../fixtures/scopes";

import {
  accessItems,
  drawings,
  heading,
  panelLinks,
  views,
} from "./account-page";
import { byClass, label } from "./design-site-test-helpers";
import {
  actions,
  busyActions,
  controlStates,
  drawnPage,
  facts,
  only,
  pendingLabels,
  waitRegion,
} from "./drawn-page";

const page = "product/account/oauth-authorize";

test("the approval page names the account and the request, and offers Allow only where its state allows", () => {
  const confirmation = "Signed in as " + onboarding.email;
  const others = [
    ["secondary", "Use another account"],
    ["quiet", "Cancel"],
  ] as const;
  for (const [state, title, line, drawn] of [
    [
      "",
      "Sign in to the Mokly CLI",
      confirmation,
      [["primary", "Allow"], ...others],
    ],
    ["/empty", "This link isn’t valid", undefined, []],
    [
      "/loading",
      "Sign in to the Mokly CLI",
      confirmation,
      [["primary", "Allowing…"], ...others],
    ],
    [
      "/error",
      "Sign in to the Mokly CLI",
      confirmation,
      [["primary", "Try again"], ...others],
    ],
    [
      "/session-loading",
      "Sign in to the Mokly CLI",
      "Loading your account…",
      [["primary", "Allow"], ...others],
    ],
  ] as const)
    for (const [where, drawing] of drawings(page + state)) {
      assert.deepEqual(heading(drawing), [title, line], where);
      assert.deepEqual(actions(drawing), drawn, where);
      // The request comes from the address, so every state that asks the
      // question draws it, the session's wait included: what the CLI asks
      // for, area by area. The device label it sent is not a fact the server
      // knows, so the page never shows it.
      const asks = drawn.length > 0;
      assert.deepEqual(
        facts(drawing).map(([term]) => term),
        asks ? ["Access"] : [],
        where,
      );
      assert.ok(!drawing.html.includes(devices.laptop), where + " device");
      assert.deepEqual(
        accessItems(drawing),
        asks ? accessLines(cliScopes) : [],
        where,
      );
      // A request the page cannot answer sends nothing, so its line says where
      // to start again and no reference is disclosed.
      assert.equal(
        drawing.html.includes("Start again from the Mokly CLI or app."),
        state === "/empty",
        where,
      );
      assert.equal(
        drawing.html.includes("<summary>Details</summary>"),
        state === "/error",
        where,
      );
    }
});

test("the CLI's answers go to its own listener, and the code page is one catalogue link away", () => {
  for (const [where, drawing] of drawings(page)) {
    // Allow and Cancel answer the CLI's loopback listener, whose own page the
    // catalogue does not draw, so neither leads to a drawing.
    assert.deepEqual(
      panelLinks(drawing).filter(
        ([name]) => name === "Allow" || name === "Cancel",
      ),
      [],
      where,
    );
    assert.ok(
      drawing.html.includes('data-mokly-link="product/account/oauth-code"'),
      where,
    );
  }
});

test("Allow's request waits on its own control and inserts nothing", () => {
  for (const [viewport, scheme] of views) {
    const where = viewport + " " + scheme;
    const resting = drawnPage(page, viewport, scheme);
    const allowing = drawnPage(page + "/loading", viewport, scheme);
    // The same controls in the same order: only Allow changed, and it shows
    // its working word, busy, while screen readers hear the operation.
    assert.deepEqual(
      actions(allowing),
      actions(resting).map(([tone, name]) => [
        tone,
        name === "Allow" ? "Allowing…" : name,
      ]),
      where,
    );
    assert.deepEqual(busyActions(allowing), ["Allowing…"], where);
    assert.deepEqual(
      pendingLabels(allowing),
      [["Allowing the Mokly CLI…", "screen-reader-only"]],
      where,
    );
    assert.deepEqual(byClass(allowing.main, "fo-wait"), [], where);
    assert.deepEqual(heading(allowing), heading(resting), where);
    // Use another account keeps its way, and the busy control leads nowhere.
    assert.deepEqual(
      panelLinks(allowing),
      panelLinks(resting).filter(([name]) => name !== "Allow"),
      where,
    );
  }
});

test("while the session read runs, the approval page draws its confirmation waiting", () => {
  for (const [viewport, scheme] of views) {
    const where = viewport + " " + scheme;
    const waiting = drawnPage(page + "/session-loading", viewport, scheme);
    const resting = drawnPage(page, viewport, scheme);
    const region = waitRegion(waiting, where);
    // The line under the title names the account the session decides, so it
    // names the read in its place, once.
    assert.deepEqual(
      pendingLabels(waiting),
      [["Loading your account…", "visible"]],
      where,
    );
    assert.equal(
      byClass(only(region, "fo-account-detail"), "fo-pending-label").length,
      1,
      where,
    );
    assert.ok(!label(waiting.main).includes(onboarding.email), where);
    // Every control is known, so each draws itself, disabled, and leads
    // nowhere until the session answers.
    assert.deepEqual(
      controlStates(region),
      [
        ["Allow", true],
        ["Use another account", true],
        ["Cancel", true],
      ],
      where,
    );
    assert.deepEqual(
      panelLinks(waiting),
      panelLinks(resting).filter(
        ([name]) => name !== "Allow" && name !== "Use another account",
      ),
      where,
    );
    // The reader is not known yet, so the header, which comes before the
    // landmark, holds the identity's placeholder, hidden from assistive
    // technology.
    assert.match(
      waiting.html,
      /<header class="fo-account-header"><div class="review-account" aria-hidden="true">/,
      where,
    );
  }
});

test("the code page shows the code where it holds one, with one way to copy it", () => {
  const title = "Paste this code into your terminal";
  const line = "Use it only where you ran mokly login.";
  for (const [state, heads, holds] of [
    ["", [title, line], true],
    ["/empty", ["This link isn’t valid", undefined], false],
    ["/error", [title, line], true],
  ] as const)
    for (const [where, drawing] of drawings(
      "product/account/oauth-code" + state,
    )) {
      assert.deepEqual(heading(drawing), heads, where);
      assert.equal(drawing.html.includes(exampleCode), holds, where);
      assert.deepEqual(
        actions(drawing),
        holds ? [["primary", "Copy code"]] : [],
        where,
      );
      assert.equal(
        drawing.html.includes("Run <code>mokly login</code> again."),
        state === "/empty",
        where,
      );
      // A copy the browser refused sent nothing: the cause stands above Copy
      // code, which keeps its label, and no reference is disclosed.
      assert.equal(
        drawing.html.includes(copyRefused.code),
        state === "/error",
        where,
      );
      assert.ok(!drawing.html.includes("<summary>Details</summary>"), where);
      // The page reads nothing, so its header names nobody.
      assert.match(
        drawing.html,
        /<header class="fo-account-header"><\/header>/,
        where,
      );
    }
});
