import assert from "node:assert/strict";
import test from "node:test";

import { entryWording } from "../packages/viewer/dist/shell/entry_wording.js";

test("entry wording keeps screen copy and recasts it for a variant", () => {
  const screen = entryWording("screen");
  assert.equal(
    screen.label("Styles this screen uses changed"),
    "Styles this screen uses changed",
  );
  assert.equal(screen.label("Screen changed"), "Screen changed");
  assert.equal(screen.noChanges, "No changes to this screen.");
  assert.equal(
    screen.sharedImpact,
    "Changed components that this screen uses affect its preview.",
  );

  const component = entryWording("component");
  assert.equal(
    component.label("Styles this screen uses changed"),
    "Styles this variant uses changed",
  );
  assert.equal(component.label("Screen changed"), "Variant changed");
  assert.equal(component.noChanges, "No changes to this variant.");
  assert.equal(
    component.sharedImpact,
    "Changed components that this variant uses affect its preview.",
  );
});

test("a component recasts each stage label for its variant", () => {
  const component = entryWording("component");
  for (const [screen, variant] of [
    ["Screen changed", "Variant changed"],
    ["No changes to this screen", "No changes to this variant"],
    ["New screen", "New variant"],
    ["Screen removed", "Variant removed"],
    ["Only excluded content changed", "Only excluded content changed"],
  ] as const)
    assert.equal(component.label(screen), variant);
});

test("each entry kind's copy matches the settled evidence copy", () => {
  const screen = entryWording("screen");
  assert.deepEqual(
    [
      screen.filesLead,
      screen.matchedStylesWithSelectors,
      screen.pageOutsideStyles,
      screen.unresolvedStylesWithSelectors,
      screen.unresolvedStylesWithoutSelectors,
      screen.excludedStylesheet,
      screen.noChanges,
      screen.stylesChanged,
      screen.componentsChanged,
      screen.sharedImpact,
    ],
    [
      "Changes to these files may affect this screen:",
      "Changed styles that apply to this screen:",
      "These changed styles also apply outside the changed components on this screen:",
      "This change can apply anywhere on the screen, so the screen stays in Changes:",
      "This change can apply anywhere on the screen, so the screen stays in Changes.",
      "This stylesheet changed, but none of the changed styles apply to this screen.",
      "No changes to this screen.",
      "Styles this screen uses changed",
      "Components this screen uses changed",
      "Changed components that this screen uses affect its preview.",
    ],
  );
  const component = entryWording("component");
  assert.deepEqual(
    [
      component.filesLead,
      component.matchedStylesWithSelectors,
      component.excludedStylesheet,
      component.noChanges,
      component.stylesChanged,
      component.componentsChanged,
      component.sharedImpact,
    ],
    [
      "Changes to these files may affect this component:",
      "Changed styles that apply to this component:",
      "This stylesheet changed, but none of the changed styles apply to this variant.",
      "No changes to this variant.",
      "Styles this variant uses changed",
      "Components this variant uses changed",
      "Changed components that this variant uses affect its preview.",
    ],
  );
  const page = entryWording("page");
  assert.deepEqual(
    [
      page.filesLead,
      page.matchedStylesWithSelectors,
      page.pageOutsideStyles,
      page.unresolvedStylesWithSelectors,
    ],
    [
      "Changes to these files may affect this page:",
      "Changed styles that apply to this page:",
      "These changed styles also apply outside the changed components on this page:",
      "This change can apply anywhere on the page, so the page stays in Changes:",
    ],
  );
  // A page has no usage records, so its wording has no shared-component sentence.
  assert.ok(!("sharedImpact" in page));
});
