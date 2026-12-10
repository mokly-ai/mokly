import { test } from "../harness";
import { signInOperator } from "../operator/support";

import { expectBarRegions, expectBarsClearOfButtons } from "./regions";

test("a full page's bar moves the window and keeps clear of its buttons, and its links take clicks", async ({
  page,
}) => {
  await signInOperator(page, "/admin", "operator-overview");
  const bar = page.locator(".fo-page-bar");
  await expectBarRegions(bar, "the operator page bar");
  await expectBarsClearOfButtons(page, { "the operator page bar": bar });
});
