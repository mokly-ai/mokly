import assert from "node:assert/strict";
import { test } from "node:test";

import type { ElementRef, StageSelection } from "@mokly/viewer";

import {
  contextChip,
  contextSubject,
  contextText,
  stageContext,
  withContext,
} from "../../../viewer/agent/message-context";
import type { StagePlace } from "../../../viewer/agent/message-context";

/*
 * The context of a message from the stage's reports, and the words of its
 * chip, as `agent-sessions-context.md` gives them.
 */

const key = "a".repeat(64);
const home = {
  screenPath: "screens/home",
  viewport: "desktop",
  colorScheme: "light",
} as const;
const place: StagePlace = { frame: home, screen: "Home" };
const hero = { path: "components/hero", title: "Hero" };
const button: ElementRef = {
  ...home,
  owner: { kind: "instance", key, copy: 0 },
  path: [0, 2],
  tag: "button",
  id: null,
  className: "hero-action primary",
  text: 42,
};

test("with no selection, the context is the frame under the stage's centre, and its chip names the screen with its frame and scheme", () => {
  const context = stageContext("jo/one", place, null);
  assert.deepEqual(context, {
    branch: "jo/one",
    frame: home,
    screenTitle: "Home",
    selection: null,
  });
  assert.deepEqual(context && contextChip(context), {
    glyph: "screen",
    name: "Home",
    place: "Desktop · Light",
  });
  const reading = stageContext(
    "jo/one",
    {
      frame: { screenPath: "docs/intro", colorScheme: "dark" },
      screen: "Intro",
    },
    null,
  );
  assert.equal(reading && contextChip(reading).place, "Reading · Dark");
});

test("a stage with no frame gives no context, and no body field", () => {
  assert.equal(stageContext("jo/one", undefined, null), undefined);
  assert.deepEqual(withContext(undefined), {});
  assert.deepEqual(withContext(null), {});
});

test("a selected instance gives its key and component, and its chip names the component in its screen", () => {
  const selection: StageSelection = {
    frame: home,
    key,
    names: { screen: "Home", component: hero },
  };
  const context = stageContext("jo/one", place, selection);
  assert.deepEqual(context?.selection, {
    kind: "instance",
    key,
    component: hero,
  });
  assert.deepEqual(context && contextChip(context), {
    glyph: "instance",
    name: "Hero",
    place: "in Home",
  });
});

test("a selected element gives its ElementRef in its own frame, and its chip names its tag and first class", () => {
  const selection: StageSelection = {
    frame: home,
    element: button,
    names: { screen: "Home", component: hero },
  };
  const context = stageContext("jo/one", undefined, selection);
  assert.deepEqual(context, {
    branch: "jo/one",
    frame: home,
    screenTitle: "Home",
    selection: { kind: "element", element: button, component: hero },
  });
  assert.deepEqual(context && contextChip(context), {
    glyph: "element",
    name: "button.hero-action",
    place: "in Home",
  });
  const plain = stageContext("jo/one", undefined, {
    ...selection,
    element: { ...button, className: null },
    names: { screen: "Home" },
  });
  assert.equal(plain?.selection?.kind, "element");
  assert.equal(plain && contextChip(plain).name, "button");
});

test("a selected frame alone gives no selection, and a selection's frame wins over the stage's centre", () => {
  const other = { ...home, screenPath: "screens/cart" };
  const context = stageContext("jo/one", place, {
    frame: other,
    names: { screen: "Cart" },
  });
  assert.equal(context?.frame.screenPath, "screens/cart");
  assert.equal(context?.screenTitle, "Cart");
  assert.equal(context?.selection, null);
});

test("each text keeps to 1,024 UTF-8 bytes with no control characters, and a title falls back to the path", () => {
  assert.equal(contextText("a\u0000b\nc"), "a b c");
  const long = contextText("é".repeat(600));
  assert.equal(new TextEncoder().encode(long).length, 1_024);
  const context = stageContext(
    "jo/one",
    { frame: home, screen: undefined },
    null,
  );
  assert.equal(context?.screenTitle, "screens/home");
  const wide = stageContext("jo/one", undefined, {
    frame: home,
    element: { ...button, className: "\u0001".repeat(3) + "x".repeat(2_000) },
  });
  const element =
    wide?.selection?.kind === "element" ? wide.selection.element : undefined;
  assert.equal(element?.className?.length, 1_024);
});

test("Remove holds against the entry and the selection, not the frame of the same entry", () => {
  const desktop = stageContext("jo/one", place, null);
  const mobile = stageContext(
    "jo/one",
    { frame: { ...home, viewport: "mobile" }, screen: "Home" },
    null,
  );
  const selected = stageContext("jo/one", place, {
    frame: home,
    element: button,
  });
  assert.ok(desktop && mobile && selected);
  assert.equal(contextSubject(desktop), contextSubject(mobile));
  assert.notEqual(contextSubject(desktop), contextSubject(selected));
});
