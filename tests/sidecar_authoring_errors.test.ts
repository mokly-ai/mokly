import assert from "node:assert/strict";
import test from "node:test";

import { withAuthoringErrors } from "../packages/mokly/src/authoring/errors.js";
import { AuthoringRuntime } from "../packages/mokly/src/authoring/runtime.js";

import { namedSession } from "./helpers/render_session.js";

const runtime = new AuthoringRuntime();
const render = <T>(body: () => T) =>
  runtime.render(namedSession(runtime, "screen"), body);

/** One of Mokly's own errors, which the author's code catches. */
function caught(message: string): void {
  try {
    withAuthoringErrors(() => {
      throw new Error(message);
    });
  } catch {
    // The author's code goes on.
  }
}

test("a render inside a render keeps its errors apart from the outer render", () => {
  assert.throws(
    () =>
      render(() => {
        assert.throws(() => render(() => caught("Inner")), {
          message: "Inner",
        });
        caught("Outer");
      }),
    { message: "Outer" },
  );
  assert.equal(
    render(() => {
      assert.throws(() => render(() => caught("Inner")));
      return "Healthy";
    }),
    "Healthy",
  );
});

test("a render inside a render that throws keeps the record of the outer render", () => {
  assert.throws(
    () =>
      render(() => {
        assert.throws(
          () =>
            render(() => {
              throw new Error("Product error");
            }),
          { message: "Product error" },
        );
        caught("Outer");
      }),
    { message: "Outer" },
  );
});
