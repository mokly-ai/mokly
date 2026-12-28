import assert from "node:assert/strict";
import { AsyncResource } from "node:async_hooks";
import test from "node:test";

import { withAuthoringErrors } from "../packages/mokly/src/authoring/errors.js";
import { AuthoringRuntime } from "../packages/mokly/src/authoring/runtime.js";

import { namedSession } from "./helpers/render_session.js";

const runtime = new AuthoringRuntime();
const named = (location: string) => namedSession(runtime, location);
const location = () => runtime.currentSession()?.location;

test("a render inside a render has its own session and gives back the outer one", () => {
  const outer = named("outer");
  const inner = named("inner");
  const seen = runtime.render(outer, () => {
    const locations = [location()];
    runtime.render(inner, () => locations.push(location()));
    locations.push(location());
    assert.throws(
      () =>
        runtime.render(inner, () => {
          throw new Error("Author error");
        }),
      { message: "Author error" },
    );
    return [...locations, location()];
  });
  assert.deepEqual(seen, ["outer", "inner", "outer", "outer"]);
  assert.equal(location(), undefined);
});

test("a render keeps the first Mokly error with its own session", () => {
  const fail = () => {
    try {
      withAuthoringErrors(() => {
        throw new Error(`Failed in ${location()}`);
      });
    } catch {
      // The author's code goes on.
    }
  };
  assert.throws(
    () =>
      runtime.render(named("outer"), () => {
        assert.throws(() => runtime.render(named("inner"), fail), {
          message: "Failed in inner",
        });
        fail();
      }),
    { message: "Failed in outer" },
  );
});

test("a render of another runtime does not give its session away", () => {
  const other = new AuthoringRuntime();
  const outer = named("outer");
  runtime.render(outer, () =>
    other.render(named("other"), () => {
      assert.equal(location(), "outer");
      assert.equal(other.currentSession()?.location, "other");
    }),
  );
  other.render(outer, () => assert.equal(location(), undefined));
});

test("work of another async context finds the running render, and none after it", () => {
  const early = new AsyncResource("author");
  runtime.withSession(named("screen"), () => {
    const seen = runtime.render(named("screen"), () =>
      early.runInAsyncScope(location),
    );
    assert.equal(seen, "screen");
    assert.equal(early.runInAsyncScope(location), undefined);
  });
});

test("asynchronous work keeps its session while another session works and renders", async () => {
  let open = () => {};
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });
  const seen: [string, string | undefined][] = [];
  const prepare = (name: string, wait: () => Promise<void> | void) =>
    runtime.withSession(named(name), async () => {
      seen.push([name, location()]);
      await wait();
      seen.push([name, location()]);
      runtime.render(runtime.session(), () => seen.push([name, location()]));
      await null;
      seen.push([name, location()]);
    });
  const first = prepare("first", () => opened);
  await prepare("second", () => {});
  open();
  await first;
  assert.deepEqual(seen, [
    ["first", "first"],
    ["second", "second"],
    ["second", "second"],
    ["second", "second"],
    ["second", "second"],
    ["first", "first"],
    ["first", "first"],
    ["first", "first"],
  ]);
});
