import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { renderToString } from "react-dom/server";

import {
  HighlightLabel,
  LabelLayer,
  labelLayerBoxes,
  labelLayerDepth,
} from "../src/highlight-label/highlight-label.js";

import { assertSameElement } from "./dom-assertions.js";

test("a label layer takes its place inline only when the host names one", () => {
  assert.equal(
    renderToString(<LabelLayer />),
    '<div class="mbk-reset" data-mokly-label-layer=""></div>',
  );
  assert.equal(
    renderToString(<LabelLayer placement="root" />),
    '<div class="mbk-reset" data-mokly-label-layer="" style="position:absolute;inset:0;pointer-events:none"></div>',
  );
  assert.equal(
    renderToString(<LabelLayer placement="viewport" />),
    '<div class="mbk-reset" data-mokly-label-layer="" style="inset:0;overflow:hidden;pointer-events:none;position:fixed;z-index:5"></div>',
  );
});

test("the layer holds its labels and hands its element to the host", () => {
  const layer = createRef<HTMLDivElement>();
  const { container } = render(
    <LabelLayer placement="root" ref={layer}>
      <HighlightLabel left={4} onSelect={() => undefined} text="A" top={8} />
    </LabelLayer>,
  );
  assertSameElement(layer.current, container.firstElementChild);
  assertSameElement(
    screen.getByRole("button", { name: "A" }).parentElement,
    layer.current,
  );
});

test("a workspace label names its instance and sits where the host measured it", () => {
  assert.equal(
    renderToString(
      <HighlightLabel
        instanceKey="a"
        left={12.5}
        onSelect={() => undefined}
        text="Button · primary"
        top={0}
      />,
    ),
    '<button class="mbk-highlight-label mbk-reset" data-instance-key="a" style="left:12.5px;top:0" type="button">Button · primary</button>',
  );
});

test("a host inspection's label names its label and states its pointer events", () => {
  assert.equal(
    renderToString(
      <HighlightLabel
        labelKey='[1,"b"]'
        left={0}
        onSelect={() => undefined}
        pointerEvents="auto"
        text="Card · <b>"
        top={40}
      />,
    ),
    '<button class="mbk-highlight-label mbk-reset" data-mokly-label-key="[1,&quot;b&quot;]" style="left:0;pointer-events:auto;top:40px" type="button">Card · &lt;b&gt;</button>',
  );
});

test("a static depiction's label with an address is a link, and the link to the shown page is the current page", () => {
  assert.equal(
    renderToString(
      <>
        <HighlightLabel
          current
          href="#nested"
          left="calc(100% - 145px)"
          text="Action · Toolbar action"
          top={77}
        />
        <HighlightLabel
          href="#details"
          left={24}
          text="Action · Footer action"
          top={236}
        />
      </>,
    ),
    '<a aria-current="page" class="mbk-highlight-label mbk-reset" href="#nested" style="left:calc(100% - 145px);top:77px">Action · Toolbar action</a>' +
      '<a class="mbk-highlight-label mbk-reset" href="#details" style="left:24px;top:236px">Action · Footer action</a>',
  );
});

test("a static depiction's label without an address is a picture of itself", () => {
  assert.equal(
    renderToString(
      <HighlightLabel
        interactive={false}
        left={20}
        text="Toolbar · toolbar"
        top="calc(50% - 22px)"
      />,
    ),
    '<span class="mbk-highlight-label mbk-reset" style="left:20px;top:calc(50% - 22px)">Toolbar · toolbar</span>',
  );
});

test("a picture states its pointer events only when its host names them", () => {
  const picture = (pointerEvents?: "auto" | "none") =>
    renderToString(
      <HighlightLabel
        interactive={false}
        left={0}
        pointerEvents={pointerEvents}
        text="A"
        top={0}
      />,
    );
  assert.equal(
    picture(),
    '<span class="mbk-highlight-label mbk-reset" style="left:0;top:0">A</span>',
  );
  assert.equal(
    picture("auto"),
    '<span class="mbk-highlight-label mbk-reset" style="left:0;pointer-events:auto;top:0">A</span>',
  );
});

test("a label that only draws keeps the keys that name it, so that a host can measure it", () => {
  assert.equal(
    renderToString(
      <HighlightLabel
        instanceKey="a"
        interactive={false}
        labelKey="label-a"
        left={20}
        text="Toolbar · toolbar"
        top={8}
      />,
    ),
    '<span class="mbk-highlight-label mbk-reset" style="left:20px;top:8px" data-instance-key="a" data-mokly-label-key="label-a">Toolbar · toolbar</span>',
  );
});

test("a layer marks the depth that its labels show, and its reader gives the id of each label that shows", () => {
  const layer = createRef<HTMLDivElement>();
  const plain = createRef<HTMLDivElement>();
  render(
    <>
      <LabelLayer depth='["phone","instance","a"]' ref={layer}>
        <HighlightLabel
          instanceKey="a"
          interactive={false}
          labelKey="label-a"
          left={0}
          text="Action · primary"
          top={0}
        />
      </LabelLayer>
      <LabelLayer ref={plain} />
    </>,
  );
  assert.ok(layer.current && plain.current);
  screen.getByText("Action · primary").getBoundingClientRect = () =>
    ({ top: 10, bottom: 29, height: 19, width: 96 }) as DOMRect;
  assert.equal(labelLayerDepth(layer.current), '["phone","instance","a"]');
  assert.equal(labelLayerDepth(plain.current), undefined);
  assert.deepEqual(
    labelLayerBoxes(layer.current).map(({ box, instanceKey, labelKey }) => ({
      instanceKey,
      labelKey,
      width: box.width,
    })),
    [{ instanceKey: "a", labelKey: "label-a", width: 96 }],
  );
});

test("each press of a label selects its instance", () => {
  let presses = 0;
  render(
    <HighlightLabel
      instanceKey="a"
      left={0}
      onSelect={() => {
        presses += 1;
      }}
      text="Button · primary"
      top={0}
    />,
  );
  const label = screen.getByRole("button", { name: "Button · primary" });
  fireEvent.click(label);
  fireEvent.click(label);
  assert.equal(presses, 2);
});

test("the layer's reader gives the box of each label that shows, with the instance that it names", () => {
  const layer = createRef<HTMLDivElement>();
  render(
    <LabelLayer ref={layer}>
      <HighlightLabel
        instanceKey="toolbar"
        left={0}
        text="Toolbar · main"
        top={0}
      />
      <HighlightLabel
        instanceKey="action"
        left={0}
        text="Action · hidden"
        top={0}
      />
    </LabelLayer>,
  );
  assert.ok(layer.current);
  screen.getByRole("button", { name: "Toolbar · main" }).getBoundingClientRect =
    () => ({ top: 330, bottom: 349, height: 19, width: 120 }) as DOMRect;
  // The other label has no box, as happy-dom gives each element by default.
  assert.deepEqual(
    labelLayerBoxes(layer.current).map(({ box, instanceKey }) => ({
      bottom: box.bottom,
      instanceKey,
      top: box.top,
    })),
    [{ bottom: 349, instanceKey: "toolbar", top: 330 }],
  );
});
