import assert from "node:assert/strict";
import test from "node:test";

import { withMembers } from "../../../tests/helpers/document_members.js";

import { end, layerFixture, start } from "./probe_layer_fixture.js";
import {
  inner,
  innerBox,
  repeatedBox,
  runtimeFixture,
} from "./probe_runtime_fixture.js";

const missing = (error: unknown) => error === "missing-instance";

test("requests name elements by session id and reject an id the frame does not hold", (t) => {
  const fixture = runtimeFixture(t, undefined, undefined, undefined, true);
  const { doc, runtime } = fixture;
  const ids = runtime.__listLayers().layers.map(([element]) => element);
  const [, innerId, repeatedId] = ids as [number, number, number];
  const button = doc.querySelector('[data-box="inner"]')!;
  button.setAttribute("style", "border: 0 solid; padding: 0");
  const measured = {
    list: runtime.__listElements([repeatedId, innerId]),
    box: runtime.__elementBoxModel(innerId)?.box,
  };
  const scroll = t.mock.method(doc.scrollingElement!, "scrollBy", () => {});
  withMembers(doc.scrollingElement!, { clientHeight: 30 });
  runtime.__scrollToElement(innerId);

  assert.throws(() => runtime.__elementBoxModel(Math.max(...ids) + 1), missing);
  button.remove();
  assert.throws(() => runtime.__scrollToElement(innerId), missing);
  // A list without the element, then its return: one scan finds it again.
  runtime.__listLayers();
  doc.querySelector("section")!.append(button);
  assert.deepEqual(runtime.__elementBoxModel(innerId)?.box, innerBox);
  assert.deepEqual(
    {
      ...measured,
      scrolls: scroll.mock.calls.map(({ arguments: args }) => args),
    },
    {
      list: [
        { element: innerId, boxes: [innerBox] },
        { element: repeatedId, boxes: [repeatedBox] },
      ].sort((a, b) => a.element - b.element),
      box: innerBox,
      scrolls: [[0, 10]],
    },
  );
});

test("an element pick stops a click on a layer and reports its session id", (t) => {
  const fixture = layerFixture(
    t,
    [[inner, null]],
    `${start(0, inner)}<a href="#next" id="link">Next</a>${end(0)}`,
  );
  const { doc, runtime, events } = fixture;
  const link = doc.querySelector("a")!;
  withMembers(doc, { elementFromPoint: () => link });
  runtime.__subscribe(["click"]);
  const { link: id } = fixture.ids();
  runtime.__pickElements(true);
  const picked = fixture.point("click", 25, link);
  runtime.__pickElements(false);
  assert.deepEqual(
    { picked, after: fixture.point("click", 25, link), events },
    {
      picked: true,
      after: false,
      events: [
        { type: "click", key: null, boxes: [], element: id },
        { type: "click", key: null, boxes: [], element: id },
      ],
    },
  );
});

test("a change of the layers sends one layers event in the next frame", (t) => {
  const fixture = layerFixture(
    t,
    [],
    '<p id="a">text</p><p id="b" class="x"></p>',
  );
  const { doc, runtime, events } = fixture;
  runtime.__subscribe(["layers"]);
  const a = doc.querySelector("#a")!;
  const record = (
    type: MutationRecordType,
    target: Node,
    attributeName: string | null = null,
  ) => ({ type, target, attributeName }) as MutationRecord;
  const count = (...batches: MutationRecord[][]) => {
    events.length = 0;
    for (const records of batches) fixture.changed(records);
    const early = events.length;
    fixture.flush();
    return early + events.filter(({ type }) => type === "layers").length;
  };
  assert.deepEqual(
    {
      tree: count([record("childList", doc.body)], [record("childList", a)]),
      text: count([record("characterData", a.firstChild!)]),
      id: count([record("attributes", a, "id")]),
      className: count([record("attributes", a, "class")]),
      style: count([record("attributes", a, "style")]),
      body: count([record("attributes", doc.body, "class")]),
      head: count([
        record("childList", doc.head),
        record("characterData", doc.head),
      ]),
    },
    { tree: 1, text: 1, id: 1, className: 1, style: 0, body: 0, head: 0 },
  );
  runtime.__subscribe([]);
  assert.equal(count([record("childList", doc.body)]), 0);
});
