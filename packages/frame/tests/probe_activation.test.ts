import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

import { withMembers } from "../../../tests/helpers/document_members.js";

import {
  inner,
  innerBox,
  outer,
  outerBox,
  repeatedBox,
  runtimeFixture,
} from "./probe_runtime_fixture.js";

test("a click without a pointer position reports the activated instance", (t) => {
  const { doc, events, runtime, win } = runtimeFixture(t);
  runtime.__subscribe(["click"]);
  const button = doc.querySelector('[data-box="inner"]')!;

  const comment = button.appendChild(doc.createComment("note"));
  for (const target of [button, comment])
    target.dispatchEvent(new win.MouseEvent("click", { bubbles: true }));

  const click = { type: "click", key: inner, boxes: [innerBox, repeatedBox] };
  assert.deepEqual(events, [click, click]);
});

test("a right-button auxclick emits no instance click and keeps its default action", (t) => {
  const { doc, events, runtime, win } = runtimeFixture(t);
  runtime.__subscribe(["click"]);
  runtime.__highlight([inner], "pick");
  const button = doc.querySelector('[data-box="inner"]')!;
  const event = new win.MouseEvent("auxclick", {
    bubbles: true,
    cancelable: true,
    button: 2,
    clientX: 25,
    clientY: 25,
    detail: 1,
  });

  button.dispatchEvent(event);

  assert.deepEqual(events, []);
  assert.equal(event.defaultPrevented, false);
});

test("a pick cancels and reports a middle click before document capture", (t) => {
  let captured = 0;
  const { doc, events, runtime, win } = runtimeFixture(
    t,
    undefined,
    undefined,
    undefined,
    false,
    (doc) => doc.addEventListener("auxclick", () => captured++, true),
  );
  runtime.__subscribe(["click"]);
  runtime.__highlight([inner], "pick");
  const button = doc.querySelector('[data-box="inner"]')!;
  const event = new win.MouseEvent("auxclick", {
    bubbles: true,
    cancelable: true,
    button: 1,
    clientX: 25,
    clientY: 25,
    detail: 1,
  });

  button.dispatchEvent(event);

  assert.equal(event.defaultPrevented, true);
  assert.deepEqual(events, [
    { type: "click", key: inner, boxes: [innerBox, repeatedBox] },
  ]);
  assert.equal(captured, 0);
});

/** A runtime whose links navigate and whose inner boxes can pass the limit. */
function failingBoxes(t: TestContext, inspectElements = false) {
  const navigation = {
    screenPath: "details",
    target: { kind: "self" },
    activation: "primary",
  } as const;
  const fixture = runtimeFixture(
    t,
    () => navigation,
    undefined,
    undefined,
    inspectElements,
  );
  const { doc, events, runtime, win } = fixture;
  runtime.__subscribe(["hover", "click", "navigation"]);
  const button = doc.querySelector<HTMLElement>('[data-box="inner"]')!;
  const fits = button.getClientRects;
  const many = Array.from(
    { length: 65 },
    (_, index) => new win.DOMRect(20 + index, 20 + index, 1, 1),
  );
  const setFits = (value: boolean) => {
    button.getClientRects = value
      ? fits
      : () =>
          Object.assign(many, { item: (index: number) => many[index] ?? null });
    fixture.changed();
  };
  const click = () => {
    events.length = 0;
    const prevented = fixture.point("click");
    return { events: [...events], prevented };
  };
  const failList = () => {
    setFits(false);
    assert.throws(runtime.__list, (error) => error === "limit");
  };
  return { ...fixture, click, failList, navigation, setFits };
}

for (const mode of ["highlight", "pick"] as const)
  test(`a good list after a failed one gives clicks back to the ${mode}`, (t) => {
    const fixture = failingBoxes(t);
    fixture.runtime.__highlight([outer], mode);
    fixture.failList();
    // The caller of the list has its error, so the frame sends none.
    fixture.flush();
    fixture.flush();
    assert.deepEqual(fixture.events, []);
    assert.deepEqual(fixture.click(), {
      events: [
        { type: "error", code: "limit" },
        { type: "navigation", navigation: fixture.navigation },
      ],
      prevented: true,
    });

    fixture.setFits(true);
    fixture.runtime.__list();
    const picked = {
      events: [{ type: "click", key: outer, boxes: [outerBox, repeatedBox] }],
      prevented: true,
    };
    assert.deepEqual(fixture.click(), picked);

    // The mode is whole again, so a failure between two clicks is reported.
    fixture.events.length = 0;
    fixture.setFits(false);
    fixture.flush();
    fixture.flush();
    assert.deepEqual(fixture.events, [{ type: "error", code: "limit" }]);

    // A pointer that measures well needs no list first.
    fixture.setFits(true);
    fixture.events.length = 0;
    fixture.point("pointermove");
    fixture.flush();
    assert.deepEqual(fixture.events, [
      { type: "hover", key: outer, boxes: [outerBox, repeatedBox] },
    ]);
    assert.deepEqual(fixture.click(), picked);
  });

test("a good list gives no clicks back to a mode that ended", (t) => {
  const fixture = failingBoxes(t);
  const { doc, runtime, win } = fixture;
  const followed = {
    events: [
      { type: "click", key: inner, boxes: [innerBox, repeatedBox] },
      { type: "navigation", navigation: fixture.navigation },
    ],
    prevented: true,
  };
  const escape = () =>
    doc.dispatchEvent(
      new win.KeyboardEvent("keydown", { key: "Escape", cancelable: true }),
    );
  for (const end of [
    () => runtime.__highlight([], "off"),
    () => {
      fixture.setFits(false);
      assert.throws(() => runtime.__highlight([inner], "highlight"));
    },
    escape,
    () => {
      fixture.failList();
      escape();
    },
  ]) {
    runtime.__highlight([outer], "highlight");
    end();
    fixture.setFits(true);
    runtime.__list();
    assert.deepEqual(fixture.click(), followed);
  }
});

test("a failed list ends the highlight and keeps the element pick", (t) => {
  const fixture = failingBoxes(t, true);
  const { doc, runtime } = fixture;
  const button = doc.querySelector('[data-box="inner"]')!;
  withMembers(doc, { elementFromPoint: () => button });
  runtime.__listLayers();
  runtime.__highlight([], "highlight");
  runtime.__pickElements(true);
  fixture.failList();
  fixture.setFits(true);
  runtime.__list();
  const [event, ...others] = fixture.click().events;
  assert.equal(event?.type, "click");
  assert.deepEqual(others, []);
});

test("a click outside the keys of a suspended highlight sends no click", (t) => {
  const fixture = failingBoxes(t, true);
  const { doc, runtime } = fixture;
  withMembers(doc, {
    elementFromPoint: () => doc.querySelector('[data-box="inner"]'),
  });
  runtime.__listLayers();
  runtime.__highlight([], "highlight");
  fixture.failList();
  fixture.setFits(true);
  assert.deepEqual(fixture.click().events, [
    { type: "navigation", navigation: fixture.navigation },
  ]);
});
