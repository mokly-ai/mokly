import assert from "node:assert/strict";
import { test } from "node:test";

import { getByRole } from "@testing-library/react";
import { useLayoutEffect, useState } from "react";

import type { CanvasStageHandle } from "@mokly/ui/canvas-stage";
import type { FramesToggleName } from "@mokly/ui/frames-filter";

import type { UseCaseFramesChoice } from "../src/shell/canvas_use_case_frames.js";
import { chosenUseCase, framesChoice } from "../src/shell/frames_filter.js";
import { InspectFrames, UseCaseFrames } from "../src/shell/inspect_frames.js";
import { useShownCanvas } from "../src/shell/root_context.js";

import {
  commandStore,
  commandView,
  initial,
  press,
} from "./shell_command_fixture.js";

const HANDLE: CanvasStageHandle = {
  fit() {},
  holdHand: () => false,
  panBy() {},
  releaseHand() {},
  run() {},
  zoomAt() {},
  zoomBy() {},
  zoomIn() {},
  zoomOut() {},
  zoomTo() {},
  zoomToBox() {},
};

function ShownSection() {
  const show = useShownCanvas()?.show;
  useLayoutEffect(() => show?.(HANDLE), [show]);
  return null;
}

function Frames({
  available = true,
  browse = true,
  dark = true,
  section = true,
  viewports = true,
}: {
  available?: boolean;
  browse?: boolean;
  dark?: boolean;
  section?: boolean;
  viewports?: boolean;
}) {
  const [state, setState] = useState(initial);
  const store = commandStore({ state }, setState);
  const [highlight, setHighlight] = useState(false);
  return (
    <>
      {section ? <ShownSection /> : null}
      <InspectFrames
        browse={browse}
        highlight={{
          state: { active: highlight, available },
          onHighlight: () => setHighlight(!highlight),
        }}
        model={{
          changed: [],
          choice: framesChoice(state.frames, state.selection.viewport),
          count: 4,
          hasDark: dark,
          viewports,
        }}
        onToggle={store.toggleFrame}
      />
    </>
  );
}

function checked(name: string | RegExp, role = "checkbox"): boolean {
  const element = getByRole(document.body, role, { name });
  assert.ok(element instanceof HTMLInputElement);
  return element.checked;
}

test("m and d press offered viewport toggles in any tab and keep the last viewport on", (t) => {
  const show = commandView(t);
  show(<Frames section={false} />);
  assert.equal(press("m"), false);
  assert.equal(press("d"), false);
  show(<Frames viewports={false} />);
  assert.equal(press("m"), false);
  assert.equal(press("d"), false);
  show(<Frames browse={false} />);
  assert.equal(press("m"), true);
  assert.equal(checked(/Mobile/u), false);
  assert.equal(press("d"), true);
  assert.equal(checked(/Desktop/u), true);
  assert.equal(press("m", { repeat: true }), false);
  assert.equal(press("m"), true);
  assert.equal(press("d"), true);
  assert.equal(checked(/Mobile/u), true);
  assert.equal(checked(/Desktop/u), false);
});

test("l cycles three scheme states even in a variant set, and needs a section and a dark view", (t) => {
  const show = commandView(t);
  show(<Frames section={false} />);
  assert.equal(press("l"), false);
  show(<Frames dark={false} />);
  assert.equal(press("l"), false);
  show(<Frames browse={false} viewports={false} />);
  assert.deepEqual([checked("Light"), checked("Dark")], [true, true]);
  for (const pair of [
    [true, false],
    [false, true],
    [true, true],
  ]) {
    assert.equal(press("l"), true);
    assert.deepEqual([checked("Light"), checked("Dark")], pair);
  }
});

test("h toggles Highlight components only while Browse shows an enabled switch", (t) => {
  const show = commandView(t);
  show(<Frames section={false} />);
  assert.equal(press("h"), false);
  show(<Frames available={false} />);
  assert.equal(press("h"), false);
  show(<Frames browse={false} />);
  assert.equal(press("h"), false);
  show(<Frames />);
  assert.equal(press("h"), true);
  assert.equal(checked("Highlight components", "switch"), true);
  assert.equal(press("h", { repeat: true }), false);
  assert.equal(press("h"), true);
  assert.equal(checked("Highlight components", "switch"), false);
});

function CaseFrames({
  available = false,
  browse = true,
  hasDark,
}: {
  available?: boolean;
  browse?: boolean;
  hasDark: boolean;
}) {
  const [highlight, setHighlight] = useState(false);
  const [choice, setChoice] = useState<UseCaseFramesChoice>({
    scheme: "light",
    viewport: "desktop",
  });
  const choose = (name: FramesToggleName) =>
    setChoice(chosenUseCase(choice, name));
  return (
    <>
      <ShownSection />
      <UseCaseFrames
        browse={browse}
        choice={choice}
        count={2}
        hasDark={hasDark}
        highlight={{
          state: { active: highlight, available },
          onHighlight: () => setHighlight(!highlight),
        }}
        onChoose={choose}
      />
    </>
  );
}

test("a use case chooses one viewport and alternates its two offered schemes", (t) => {
  const show = commandView(t);
  show(<CaseFrames hasDark={false} />);
  assert.equal(press("l"), false);
  show(<CaseFrames hasDark />);
  assert.equal(press("m"), true);
  assert.equal(checked("Mobile", "radio"), true);
  assert.equal(press("d"), true);
  assert.equal(checked("Desktop", "radio"), true);
  assert.equal(press("l"), true);
  assert.equal(checked("Dark", "radio"), true);
  assert.equal(press("l"), true);
  assert.equal(checked("Light", "radio"), true);
});

test("h toggles a use case's Highlight components only while Browse shows an enabled switch", (t) => {
  const show = commandView(t);
  show(<CaseFrames hasDark />);
  assert.equal(press("h"), false);
  show(<CaseFrames available browse={false} hasDark />);
  assert.equal(press("h"), false);
  show(<CaseFrames available hasDark />);
  assert.equal(press("h"), true);
  assert.equal(checked("Highlight components", "switch"), true);
});
