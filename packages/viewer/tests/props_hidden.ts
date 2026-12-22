import type { TestContext } from "node:test";

import { PROPS_SECTION_SHOWN } from "../src/shell/props_section.js";

/**
 * Skip a test of the Props section, and say so, while Inspect does not show
 * it. The test returns at once then.
 */
export function propsHidden(t: Pick<TestContext, "skip">): boolean {
  if (PROPS_SECTION_SHOWN) return false;
  t.skip("Inspect shows no Props section");
  return true;
}
