/**
 * Escape from inside a frame steps the canvas selection up: a nested
 * instance to the instance that holds it, and a selected element to the top
 * instance of its copy, with the frame's listed layers.
 */
import assert from "node:assert/strict";
import test from "node:test";

import { act } from "@testing-library/react";

import {
  canvasPlans,
  fakeAdapter,
  registerDom,
  renderInShell,
} from "./canvas_frame_fixture.js";
import { Root, Selection, type Seen } from "./canvas_shell_keys_fixture.js";
import { BADGE, COPY_LAYERS, renderCopies } from "./copy_selection_fixture.js";
import { flush } from "./data_fakes.js";
import { inst, instance, ranges, root } from "./layers_fixture.js";

test("Escape from inside a frame steps a nested instance up to the instance that holds it, then clears an outermost one", async (t) => {
  registerDom(t);
  const [base] = canvasPlans("components/action");
  assert.ok(base?.preview?.usage);
  // The component page's root range holds a Toolbar, which holds an Icon.
  const [toolbar, icon] = ["a", "b"].map((digit) => digit.repeat(64)) as [
    string,
    string,
  ];
  const usage = {
    ...base.preview.usage,
    instances: [
      instance(toolbar, "components/toolbar", "top"),
      instance(icon, "components/icon", "glyph", toolbar),
    ],
    slots: [],
    ranges: ranges([root()], [inst(toolbar), 0], [inst(icon), 1]),
  };
  const plan = { ...base, preview: { ...base.preview, usage } };
  const { adapter, mounts } = fakeAdapter();
  const seen: Seen = {};
  const view = renderInShell(
    adapter,
    plan.entry.path,
    <Root plan={plan}>
      <Selection mode="inspect" plans={[plan]} seen={seen} />
    </Root>,
  );
  const escape = () =>
    act(() => mounts[0]!.onEvent!({ type: "canvas-key", key: "escape" }));
  try {
    await act(flush);
    act(() => seen.selection!.selectInstance(plan.key, icon, false));
    const selected = { kind: "instance", frame: plan.key } as const;
    assert.deepEqual(seen.selection!.state.selected, {
      ...selected,
      key: icon,
      copy: "r-2",
    });
    escape();
    assert.deepEqual(seen.selection!.state.selected, {
      ...selected,
      key: toolbar,
      copy: "r-1",
    });
    assert.equal(seen.selection!.state.reveal, 1);
    // The root range is no instance, and a set's frame does not stay.
    escape();
    assert.equal(seen.selection!.state.selected, undefined);
  } finally {
    view.unmount();
  }
});

test("Escape from inside a frame steps a selected element up with the frame's listed layers", async (t) => {
  const copies = await renderCopies(t, async () => [], "", COPY_LAYERS);
  const { escape, plan, registry, seen, session } = copies;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  act(() =>
    seen.dispatch!({
      type: "select",
      generation: session.generation,
      selected: { kind: "element", frame: plan.key, element: 3 },
      reveal: false,
    }),
  );
  // The `b` of the Badge's second copy is a top element of that copy.
  escape();
  assert.deepEqual(seen.picks!.state.selected, {
    kind: "instance",
    frame: plan.key,
    key: BADGE,
    copy: "r-5",
  });
});
