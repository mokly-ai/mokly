import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { render } from "@testing-library/react";

import {
  DocumentScrollContext,
  useDocumentScroll,
  type DocumentScroll,
} from "../src/shell/canvas_document_scroll.js";

import { unregisterDom } from "./dom_teardown.js";

before(() => GlobalRegistrator.register());
after(unregisterDom);

function Frame({ scroll }: { scroll: DocumentScroll }) {
  useDocumentScroll(scroll);
  return null;
}

test("a slow wheel's parts of a pixel add up to whole pixels, and another document starts at none", () => {
  const target: { current: DocumentScroll | null } = { current: null };
  const first: number[] = [];
  const second: number[] = [];
  const scrollFirst = (deltaY: number) => first.push(deltaY);
  const scrollSecond = (deltaY: number) => second.push(deltaY);
  const frame = (scroll: DocumentScroll) => (
    <DocumentScrollContext value={target}>
      <Frame scroll={scroll} />
    </DocumentScrollContext>
  );
  const { rerender, unmount } = render(frame(scrollFirst));
  for (let turn = 0; turn < 10; turn += 1) target.current!(0.25);
  target.current!(-1.75);
  target.current!(90.75);
  assert.deepEqual(first, [1, 1, -1, 90]);

  rerender(frame(scrollSecond));
  target.current!(0.75);
  assert.deepEqual(second, []);
  target.current!(0.25);
  assert.deepEqual(second, [1]);
  unmount();
  assert.equal(target.current, null);
});
