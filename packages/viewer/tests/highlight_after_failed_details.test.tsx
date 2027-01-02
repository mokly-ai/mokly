/** The Highlight components switch after the routed entry's details failed. */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, within } from "@testing-library/react";

import { flush } from "./data_fakes.js";
import { HOME, press, renderHostedViewer } from "./host_tab_fixture.js";
import { richDetails } from "./reader_unknown_fixtures.js";

const READY = {
  disabled: false,
  reason: "Inspect component regions and their supplied props.",
};
/** The fixture's component renders no other component. */
const EMPTY = {
  disabled: true,
  reason: "No registered components are used in this view.",
};
const ROUTES = [
  ["a screen", HOME, READY],
  ["a use case", "tour", READY],
  ["a component", "components/action", EMPTY],
] as const;

for (const [kind, screenPath, delivered] of ROUTES)
  test(`the highlight switch of ${kind} says that its details failed, until a retry brings them`, async (t) => {
    const details = new Map(richDetails().map((file) => [file.path, file]));
    let offline = true;
    const { container } = await renderHostedViewer(t, {
      defaultSelection: { screenPath },
      detail: (path) => {
        const file = details.get(path);
        if (offline || !file) throw new Error("The details are offline.");
        return file;
      },
    });
    const highlight = () => {
      const control = within(container).getByRole<HTMLInputElement>("switch", {
        hidden: true,
        name: "Highlight components",
      });
      const reason = container.ownerDocument.getElementById(
        control.getAttribute("aria-describedby") ?? "",
      );
      return { disabled: control.disabled, reason: reason?.textContent };
    };

    assert.deepEqual(highlight(), {
      disabled: true,
      reason: "This preview could not be loaded.",
    });

    offline = false;
    await press(
      within(container).getAllByRole("button", { name: "Try again" })[0]!,
    );
    await act(flush);
    assert.deepEqual(highlight(), delivered);
  });
