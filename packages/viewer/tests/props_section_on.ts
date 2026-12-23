import type { TestContext } from "node:test";

/** Show Inspect's Props section in this test, whatever the product's switch says. */
export function showPropsSection(t: Pick<TestContext, "after">): void {
  globalThis.moklyPropsSection = true;
  t.after(() => {
    globalThis.moklyPropsSection = undefined;
  });
}
