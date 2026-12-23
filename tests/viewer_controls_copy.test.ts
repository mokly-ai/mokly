import assert from "node:assert/strict";
import test from "node:test";

import { CONTROLS_COPY as VIEWER } from "../packages/viewer/dist/shell/component_controls_copy.js";

import { COPY_EXAMPLES, FUNCTIONS } from "./fixtures/control_copy_examples.js";

const COPY_TEXT = {
  tab: "Props",
  heading: "Edit props",
  readonlyHeading: "Saved props",
  restored: "Saved props restored.",
  updating: "Updating preview…",
  preparing: "Preparing to edit props…",
  preparingFailed: "Editing could not start.",
  loading: "Loading props…",
  loadFailed: "Props couldn’t be loaded.",
  published: "Open this catalogue locally to edit props.",
  failedTitle: "The preview could not be updated",
  failedBody: "Your edits are kept. The preview shows the last valid props.",
  failedSavedBody: "Your edits are kept. The preview shows the saved props.",
  retry: "Try again",
  invalid:
    "Check the highlighted values. The preview shows the last valid props.",
  invalidSaved:
    "Check the highlighted values. The preview shows the saved props.",
  removed: "Removed entries show their saved props.",
  readonlyProps: "These props are read-only.",
  noProps: "This entry renders without props.",
  invalidTogether: "These values are not valid together.",
  expiredTitle: "The preview of your edits expired",
  expiredBody: "Your edits are kept. The preview shows the saved props.",
  expiredAction: "Update preview",
  setAction: "Set",
  uncontrolled: "Read-only props",
  slots: "Slots",
  notSet: "Not set",
  chooseValue: "Choose a value",
  chooseAvailable: "Choose an available value.",
  propsUnavailable: "Props are unavailable for this screen.",
} as const;

test("the viewer's Props controls use the settled copy", () => {
  assert.deepEqual(
    Object.keys(VIEWER).sort(),
    [...Object.keys(COPY_TEXT), ...FUNCTIONS, "edited"].sort(),
  );
  for (const [key, value] of Object.entries(COPY_TEXT))
    assert.equal(VIEWER[key as keyof typeof COPY_TEXT], value, key);
  for (const key of FUNCTIONS)
    assert.equal(typeof VIEWER[key], "function", key);
  for (const [input, expected] of COPY_EXAMPLES)
    FUNCTIONS.forEach((key, index) => {
      assert.equal(
        Reflect.apply(VIEWER[key], undefined, input),
        expected[index],
        `${key}(${input.join(", ")})`,
      );
    });
});

test("the foot of the form counts the edited props", () => {
  assert.equal(VIEWER.edited(1), "1 prop edited");
  assert.equal(VIEWER.edited(2), "2 props edited");
});

test("number fields name their bounds and step in the settled forms", () => {
  assert.equal(VIEWER.range(0, 24, 1), "0–24");
  assert.equal(VIEWER.range(0), "0 or more");
  assert.equal(VIEWER.range(undefined, 24), "24 or less");
  assert.equal(VIEWER.range(), "");
  assert.equal(VIEWER.range(2, 8, 2), "2–8 in steps of 2");
  assert.equal(VIEWER.range(undefined, undefined, 0.1), "In steps of 0.1");
  assert.equal(VIEWER.numberError(0, 24, 1), "Enter a number from 0 to 24.");
  assert.equal(VIEWER.numberError(0), "Enter a number of 0 or more.");
  assert.equal(
    VIEWER.numberError(undefined, 24),
    "Enter a number of 24 or less.",
  );
  assert.equal(VIEWER.numberError(), "Enter a number.");
  assert.equal(
    VIEWER.numberError(2, 8, 2),
    "Enter a number from 2 to 8 in steps of 2.",
  );
  assert.equal(
    VIEWER.numberError(undefined, undefined, 0.1),
    "Enter a number in steps of 0.1.",
  );
});

test("negative bounds, whole numbers, and text lengths read in the settled forms", () => {
  assert.equal(VIEWER.range(-10, -1), "-10 to -1");
  assert.equal(VIEWER.range(-5, 5, 2), "-5 to 5 in steps of 2");
  assert.equal(VIEWER.range(-5), "-5 or more");
  assert.equal(
    VIEWER.wholeNumberError(0, 32),
    "Enter a whole number from 0 to 32.",
  );
  assert.equal(
    VIEWER.wholeNumberError(0),
    "Enter a whole number of 0 or more.",
  );
  assert.equal(
    VIEWER.wholeNumberError(undefined, 9),
    "Enter a whole number of 9 or less.",
  );
  assert.equal(VIEWER.wholeNumberError(), "Enter a whole number.");
  assert.equal(VIEWER.textError(2, 2), "Enter 2 characters.");
  assert.equal(VIEWER.textError(1, 1), "Enter 1 character.");
  assert.equal(VIEWER.textError(2, 5), "Enter 2 to 5 characters.");
  assert.equal(VIEWER.textError(0, 5), "Enter up to 5 characters.");
  assert.equal(VIEWER.textError(undefined, 1), "Enter up to 1 character.");
  assert.equal(VIEWER.textError(1), "Enter at least 1 character.");
  assert.equal(VIEWER.textError(3), "Enter at least 3 characters.");
  assert.equal(VIEWER.textError(), "Enter an allowed value.");
});
