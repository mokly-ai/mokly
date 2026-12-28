/**
 * The prop edit on stored screens: once the live screens are ready, the
 * stage draws the edit that the Props tab records, and no other change.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { drawnPage } from "./drawn-page";

// Catches a live stage that borrows another scenario's change, such as the
// agent turn's wider action, for an edit that sets only the hero's tone.
test("the live screens of a prop edit draw the edited tone and keep the action's width", () => {
  for (const viewport of ["desktop", "mobile"] as const) {
    const { html } = drawnPage("app/viewer/branch/props/live", viewport);
    const actions = [...html.matchAll(/class="(fo-sample-action[^"]*)"/g)].map(
      (match) => match[1],
    );
    assert.ok(actions.length > 0, viewport);
    for (const action of actions) {
      assert.match(action, /\bfo-sample-action-accent\b/, viewport);
      assert.doesNotMatch(action, /\bfo-sample-action-wide\b/, viewport);
    }
  }
});
