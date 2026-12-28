import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { render, screen } from "@testing-library/react";

import { ControlsPanel } from "../src/controls-panel/controls-panel.js";

import { assertSameList } from "./dom-assertions.js";

const WORDING = {
  edited: "2 props edited",
  heading: "Edit props",
  reset: "Reset to Default",
};

test("with edits, Reset of a static depiction links to the reset, and without them it leaves", () => {
  const { rerender } = render(
    <ControlsPanel dirty resetHref="../reset/" wording={WORDING} />,
  );
  const reset = screen.getByRole("link", { name: "Reset to Default" });
  assert.equal(reset.getAttribute("href"), "../reset/");
  assert.equal(reset.className, "mbk-controls-reset mbk-reset");
  assert.deepEqual(
    screen.queryAllByRole("button").map((element) => element.textContent),
    [],
  );
  rerender(
    <ControlsPanel dirty={false} resetHref="../reset/" wording={WORDING} />,
  );
  assert.deepEqual(
    screen.queryAllByRole("link").map((element) => element.textContent),
    [],
  );
  assertSameList(screen.queryAllByRole("button"), []);
});

test("the alert's action and a failed start's action link to the artboards that show them", () => {
  render(
    <ControlsPanel
      alert={{
        action: "Update preview",
        body: "Your edits are kept.",
        title: "The preview of your edits expired",
      }}
      dirty
      retryHref="../pending/"
      start={{
        action: "Try again",
        status: "failed",
        text: "Editing could not start.",
      }}
      startHref="../preparing/"
      wording={WORDING}
    />,
  );
  assert.equal(
    screen.getByRole("link", { name: "Update preview" }).getAttribute("href"),
    "../pending/",
  );
  assert.equal(
    screen.getByRole("link", { name: "Try again" }).getAttribute("href"),
    "../preparing/",
  );
});
