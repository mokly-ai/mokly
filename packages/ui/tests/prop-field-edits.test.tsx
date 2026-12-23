import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent, render, screen } from "@testing-library/react";

import { PropField, ReadOnlyRows } from "../src/prop-field/prop-field.js";

import { assertSameElement } from "./dom-assertions.js";
import { field } from "./prop-field-fixture.js";

test("an edited field offers its Undo, which moves the focus to the control that it restores", () => {
  const reports: unknown[][] = [];
  const { rerender } = render(<PropField {...field({}, reports)} />);
  assertSameElement(screen.queryByRole("button", { name: "Undo label" }), null);
  rerender(<PropField {...field({ edited: true }, reports)} />);
  const undo = screen.getByRole("button", { name: "Undo label" });
  undo.focus();
  fireEvent.click(undo);
  assert.deepEqual(reports, [["undo"]]);
  rerender(<PropField {...field({}, reports)} />);
  assertSameElement(document.activeElement, screen.getByLabelText("label"));
});

test("the Undo of a field that returns to Not set moves the focus to Set", () => {
  const props = field({ edited: true, optional: true });
  const { rerender } = render(<PropField {...props} />);
  fireEvent.click(screen.getByRole("button", { name: "Undo label" }));
  rerender(<PropField {...props} edited={false} supplied={false} />);
  assertSameElement(
    document.activeElement,
    screen.getByRole("checkbox", { name: "Set label" }),
  );
});

test("a field whose edit ends without Undo leaves the focus alone", () => {
  const { rerender } = render(<PropField {...field({ edited: true })} />);
  rerender(<PropField {...field()} />);
  assertSameElement(document.activeElement, document.body);
});

test("read-only props are a named list with each value, and slots take one line each", () => {
  const { container, rerender } = render(
    <ReadOnlyRows
      label="Read-only props"
      rows={[
        { name: "destination", value: '"details"' },
        { name: "Slots", value: ["header", "footer"] },
      ]}
    />,
  );
  const list = container.querySelector("dl");
  assert.equal(list?.getAttribute("aria-label"), "Read-only props");
  assert.deepEqual(
    [...container.querySelectorAll("dt")].map((name) => [
      name.textContent,
      [...(name.nextElementSibling?.children ?? [])].map(
        (value) => value.textContent,
      ),
    ]),
    [
      ["destination", ['"details"']],
      ["Slots", ["header", "footer"]],
    ],
  );
  rerender(<ReadOnlyRows label="Read-only props" rows={[]} />);
  assertSameElement(container.querySelector("dl"), null);
});
