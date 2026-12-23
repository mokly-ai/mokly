import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ComponentProps, RefCallback } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  ControlsPanel,
  SavedPropsPanel,
  type ControlsFocus,
} from "../src/controls-panel/controls-panel.js";

import { assertSameElement } from "./dom-assertions.js";

const WORDING = {
  edited: "2 props edited",
  heading: "Edit props",
  reset: "Reset to Default",
};

type PanelProps = ComponentProps<typeof ControlsPanel>;

/** The edit form of the saved props, with its fields and its reports. */
function form(props: Partial<PanelProps> = {}, reports: string[] = []) {
  return (
    <ControlsPanel
      dirty={false}
      onReset={() => reports.push("reset")}
      onRetry={() => reports.push("retry")}
      onStart={() => reports.push("start")}
      wording={WORDING}
      {...props}
    >
      <input aria-label="label" />
    </ControlsPanel>
  );
}

/** A focus function that records each named element. */
function recorder(found: Map<ControlsFocus, HTMLElement>) {
  return (name: ControlsFocus): RefCallback<HTMLElement> =>
    (element) => {
      if (element) found.set(name, element);
    };
}

test("the saved props' form keeps the shell's markup", () => {
  assert.equal(
    renderToStaticMarkup(form()),
    '<section class="mbk-component-controls mbk-reset"><h3 class="mbk-controls-title mbk-reset" tabindex="-1">Edit props</h3><fieldset class="mbk-control-fieldset mbk-reset"><input aria-label="label"/></fieldset><div class="mbk-controls-foot mbk-reset"><p class="mbk-controls-restored mbk-reset" role="status"></p></div></section>',
  );
});

test("the foot counts the edits beside Reset, which reports each press", () => {
  const reports: string[] = [];
  render(form({ dirty: true }, reports));
  assert.equal(
    screen.getByText("2 props edited").className,
    "mbk-controls-edited mbk-reset",
  );
  const reset = screen.getByRole("button", { name: "Reset to Default" });
  fireEvent.click(reset);
  assert.deepEqual(reports, ["reset"]);
});

test("without edits the foot offers no Reset and no count", () => {
  render(form());
  assertSameElement(screen.queryByRole("button"), null);
  assertSameElement(screen.queryByText("2 props edited"), null);
});

test("an alert names what failed, and a failed render offers its action", () => {
  const reports: string[] = [];
  const { rerender } = render(
    form({ alert: { text: "These values are not valid together." } }, reports),
  );
  assert.equal(
    screen.getByRole("alert").outerHTML,
    '<p class="mbk-control-alert mbk-reset" role="alert">These values are not valid together.</p>',
  );
  rerender(
    form(
      {
        alert: {
          action: "Update preview",
          body: "Your edits are kept. The preview shows the saved props.",
          title: "The preview of your edits expired",
        },
      },
      reports,
    ),
  );
  const alert = screen.getByRole("alert");
  assert.equal(
    within(alert).getByText("The preview of your edits expired").tagName,
    "STRONG",
  );
  fireEvent.click(
    within(alert).getByRole("button", { name: "Update preview" }),
  );
  assert.deepEqual(reports, ["retry"]);
});

test("a reset announces itself in the status that the form always holds", () => {
  const { rerender } = render(form());
  const status = screen.getByRole("status");
  assert.equal(status.textContent, "");
  rerender(form({ restored: "Saved props restored." }));
  assertSameElement(screen.getByRole("status"), status);
  assert.equal(status.textContent, "Saved props restored.");
});

test("the fields wait while editing starts, and a failed start offers its action", () => {
  const reports: string[] = [];
  const { container, rerender } = render(
    form(
      { start: { status: "preparing", text: "Preparing to edit props…" } },
      reports,
    ),
  );
  const fieldset = container.querySelector("fieldset");
  assert.equal(fieldset?.disabled, true);
  const notice = screen.getByText("Preparing to edit props…");
  assert.equal(notice.getAttribute("role"), "status");
  assert.equal(notice.getAttribute("tabindex"), "-1");
  rerender(
    form(
      {
        start: {
          action: "Try again",
          status: "failed",
          text: "Editing could not start.",
        },
      },
      reports,
    ),
  );
  assert.equal(fieldset?.disabled, true);
  assertSameElement(screen.queryByText("Preparing to edit props…"), null);
  const alert = screen.getByRole("alert");
  assert.equal(alert.textContent, "Editing could not start. Try again");
  fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
  assert.deepEqual(reports, ["start"]);
  rerender(form({}, reports));
  assert.equal(fieldset?.disabled, false);
});

test("the form names its heading, its fields, and its start notice for the host's focus", () => {
  const found = new Map<ControlsFocus, HTMLElement>();
  render(
    form({
      focus: recorder(found),
      start: { status: "preparing", text: "Preparing to edit props…" },
    }),
  );
  assert.deepEqual([...found.keys()].sort(), ["fields", "heading", "notice"]);
  assert.equal(found.get("heading")?.tagName, "H3");
  assert.equal(found.get("fields")?.tagName, "FIELDSET");
  assert.equal(found.get("notice")?.textContent, "Preparing to edit props…");
});

test("content without a control follows the fields", () => {
  const { container } = render(form({ extra: <p>Uncontrolled props</p> }));
  assert.equal(
    container.querySelector("fieldset")?.nextElementSibling?.textContent,
    "Uncontrolled props",
  );
});

test("saved props that cannot be edited name the reason and offer no action", () => {
  const found = new Map<ControlsFocus, HTMLElement>();
  const panel = (
    <SavedPropsPanel
      focus={recorder(found)}
      heading="Saved props"
      notice="Removed entries show their saved props."
      title="Default"
    >
      <dl aria-label="Supplied props" />
    </SavedPropsPanel>
  );
  assert.equal(
    renderToStaticMarkup(panel),
    '<section class="mbk-component-controls mbk-reset"><div class="mbk-controls-heading mbk-reset"><h3 class="mbk-reset" tabindex="-1">Saved props</h3><p class="mbk-reset">Default</p></div><p class="mbk-controls-notice mbk-reset">Removed entries show their saved props.</p><dl aria-label="Supplied props"></dl></section>',
  );
  render(panel);
  assert.deepEqual([...found.keys()], ["heading"]);
  assertSameElement(screen.queryByRole("button"), null);
});
