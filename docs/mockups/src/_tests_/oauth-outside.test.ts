/**
 * The approval page for an app outside Mokly, which connects to the MCP
 * endpoint: its title holds the name that the app gave, and its facts say
 * what that name is worth, where the access goes and what the app may do.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { onboarding } from "../fixtures/product-states";

import { accessItems, drawings, heading, panelLinks } from "./account-page";
import { byClass, label } from "./design-site-test-helpers";
import {
  actions,
  busyActions,
  controlStates,
  facts,
  pendingLabels,
  waitRegion,
} from "./drawn-page";

const page = "app/account/oauth-authorize/outside";

/** What every outside approval says an app may do. */
const access = [
  "Projects: read",
  "Publications: read",
  "Reviews: read",
  "Threads: write",
];

/** The controls of a confirmation, Allow first. */
const confirm = [
  ["primary", "Allow"],
  ["secondary", "Use another account"],
  ["quiet", "Cancel"],
] as const;

/** How many Not verified badges one drawing holds. */
function warnings(html: string): number {
  return html.split('data-testid="firna-badge-warning"').length - 1;
}

test("an outside app's approval names the app, where its access goes and what it may do", () => {
  const signedIn = "Signed in as " + onboarding.email;
  for (const [state, title, rows, badged] of [
    [
      "",
      "Connect Capy",
      [
        ["App", "Capy" + "Not verified"],
        ["Sends access to", "capy.ai"],
      ],
      1,
    ],
    // The title already names a checked app, so App would only repeat it.
    ["/verified", "Connect Claude", [["Sends access to", "claude.ai"]], 0],
    // An app on this computer has no domain, and it is never checked.
    [
      "/local",
      "Connect Cursor",
      [
        ["App", "Cursor" + "Not verified"],
        ["Sends access to", "An app on this computer"],
      ],
      1,
    ],
  ] as const)
    for (const [where, drawing] of drawings(page + state)) {
      assert.deepEqual(heading(drawing), [title, signedIn], where);
      // The value of App is the name, then its badge.
      assert.deepEqual(
        facts(drawing).map(([term, value]) =>
          term === "Access" ? [term] : [term, value],
        ),
        [...rows, ["Access"]],
        where,
      );
      assert.deepEqual(accessItems(drawing), access, where);
      assert.equal(warnings(drawing.html), badged, where);
      assert.deepEqual(actions(drawing), confirm, where);
      // No notice and no checkbox: the facts and the three controls are all.
      assert.deepEqual(byClass(drawing.main, "fo-note"), [], where);
      assert.ok(!drawing.html.includes('role="checkbox"'), where);
    }
});

test("Allow for an outside app waits on its own control, and a refusal is reported beside it", () => {
  for (const [where, drawing] of drawings(page + "/loading")) {
    assert.deepEqual(busyActions(drawing), ["Allowing…"], where);
    assert.deepEqual(
      pendingLabels(drawing),
      [["Allowing Capy…", "screen-reader-only"]],
      where,
    );
  }
  for (const [where, drawing] of drawings(page + "/error")) {
    assert.deepEqual(
      actions(drawing),
      [["primary", "Try again"], ...confirm.slice(1)],
      where,
    );
    assert.ok(drawing.html.includes("<summary>Details</summary>"), where);
  }
});

test("before the server names the app, the page waits in its own layout with every control disabled", () => {
  const id = "app/account/oauth-authorize/outside-session-loading";
  for (const [where, drawing] of drawings(id)) {
    const region = waitRegion(drawing, where);
    assert.deepEqual(
      heading(drawing),
      ["Connect an app", "Loading your account…"],
      where,
    );
    assert.deepEqual(
      pendingLabels(drawing),
      [["Loading your account…", "visible"]],
      where,
    );
    // The name and the domain are not known yet; the three reads are.
    assert.deepEqual(
      facts(drawing).map(([term]) => term),
      ["App", "Sends access to", "Access"],
      where,
    );
    assert.equal(byClass(region, "fo-wait-text").length, 2, where);
    assert.deepEqual(accessItems(drawing), access, where);
    assert.ok(!label(drawing.main).includes("Capy"), where);
    assert.equal(warnings(drawing.html), 0, where);
    assert.deepEqual(
      controlStates(region),
      [
        ["Allow", true],
        ["Use another account", true],
        ["Cancel", true],
      ],
      where,
    );
    assert.match(
      drawing.html,
      /<header class="fo-account-header"><div class="review-account" aria-hidden="true">/,
      where,
    );
  }
});

test("a failed read of the app gives its reference and Try again, and nothing to approve", () => {
  const id = "app/account/oauth-authorize/outside-unreadable";
  for (const [where, drawing] of drawings(id)) {
    assert.deepEqual(
      heading(drawing),
      ["Connect an app", "Signed in as " + onboarding.email],
      where,
    );
    assert.ok(label(drawing.main).includes("This app couldn’t load"), where);
    assert.ok(drawing.html.includes("<summary>Details</summary>"), where);
    assert.deepEqual(actions(drawing), [["primary", "Try again"]], where);
    assert.deepEqual(
      panelLinks(drawing).filter(([name]) => name === "Try again"),
      [["Try again", page]],
      where,
    );
    assert.deepEqual(facts(drawing), [], where);
  }
});

test("once Allow has opened an app through its custom scheme, the page says where to go on and offers nothing", () => {
  for (const [where, drawing] of drawings(page + "/local/done")) {
    assert.deepEqual(
      heading(drawing),
      ["Continue in Cursor", undefined],
      where,
    );
    assert.deepEqual(actions(drawing), [], where);
    assert.deepEqual(facts(drawing), [], where);
    assert.match(
      drawing.html,
      /<header class="fo-account-header"><div class="review-account"(?! aria-hidden)/,
      where,
    );
  }
  // Cursor's Allow leads to that page, and a web app's leads nowhere.
  for (const [where, drawing] of drawings(page + "/local"))
    assert.deepEqual(
      panelLinks(drawing).filter(([name]) => name === "Allow"),
      [["Allow", page + "/local/done"]],
      where,
    );
  for (const [where, drawing] of drawings(page))
    assert.deepEqual(
      panelLinks(drawing).filter(([name]) => name === "Allow"),
      [],
      where,
    );
});
