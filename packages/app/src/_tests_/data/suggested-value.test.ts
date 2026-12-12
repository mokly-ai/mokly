import assert from "node:assert/strict";
import { test } from "node:test";

import {
  blurSuggestedValue,
  createSuggestedValue,
  editSuggestedValue,
  focusSuggestedValue,
  shownSuggestedValue,
  updateAutomaticValue,
} from "../../data/suggested-value";

test("a queued automatic value stays behind the focused DOM snapshot", () => {
  let values = updateAutomaticValue(createSuggestedValue(), "first");
  values = updateAutomaticValue(values, "second");
  values = focusSuggestedValue(values, "first");
  values = updateAutomaticValue(values, "third");
  assert.equal(shownSuggestedValue(values), "first");

  values = editSuggestedValue(values, "chosen-by-reader");
  values = blurSuggestedValue(values);
  assert.equal(shownSuggestedValue(values), "chosen-by-reader");
});

test("an untouched field accepts its latest suggestion after blur", () => {
  let values = updateAutomaticValue(createSuggestedValue(), "first");
  values = focusSuggestedValue(values, "first");
  values = updateAutomaticValue(values, "second");
  assert.equal(shownSuggestedValue(values), "first");
  values = blurSuggestedValue(values);
  assert.equal(shownSuggestedValue(values), "second");
});

test("an empty manual value remains manually owned", () => {
  let values = updateAutomaticValue(createSuggestedValue(), "automatic");
  values = focusSuggestedValue(values, "automatic");
  values = editSuggestedValue(values, "");
  values = updateAutomaticValue(values, "later");
  values = blurSuggestedValue(values);
  assert.equal(shownSuggestedValue(values), "");
});
