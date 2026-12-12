import type { Page } from "@playwright/test";

import { projectPathFor, workspaceSettingsPathFor } from "./addresses";
import { downgradeToFree } from "./database-fixture";
import {
  currentWorkspaceId,
  expect,
  freshEmail,
  open,
  signIn,
  test,
} from "./harness";
import { apiOrigin } from "./origins";
import { createProject } from "./project-setup";
import { makePrivate } from "./visibility";

/**
 * On a phone, a viewer card's Open billing replaces the viewer page with the
 * full-screen Billing route, whose bar goes back to that page, named by the
 * project's name, by undoing the entry that Open billing pushed.
 */

/** The name of one project, read from the real API. */
async function projectName(page: Page, projectId: string): Promise<string> {
  return page.evaluate(
    async ([origin, id]) => {
      const answer = await fetch(`${origin}/v1/projects/${id}`, {
        credentials: "include",
      });
      if (!answer.ok) throw new Error(`project read failed: ${answer.status}`);
      return ((await answer.json()) as { name: string }).name;
    },
    [apiOrigin, projectId] as const,
  );
}

test("the compact Billing route goes back to the viewer page whose card opened it, named by the project", async ({
  page,
}) => {
  await signIn(page, freshEmail("back-viewer"));
  const projectId = await createProject(page, "Back Viewer Org");
  const workspaceId = await currentWorkspaceId(page);
  // A private project back on the free plan offers its owner Open billing on
  // its stage.
  await makePrivate(page, projectId);
  downgradeToFree(workspaceId);
  const name = await projectName(page, projectId);
  const billing = await workspaceSettingsPathFor(page, workspaceId, "billing");
  await open(page, await projectPathFor(page, projectId));
  const card = page.getByTestId("stage-open-billing");
  await expect(card).toBeVisible();
  const opened = new URL(page.url());
  const viewer = opened.pathname + opened.search;

  await card.click();
  await page.waitForURL((url) => url.pathname === billing);
  const back = page.getByRole("link", { name, exact: true });
  await expect(back).toHaveAttribute("href", viewer);
  await expect(page.getByRole("link", { name: "Settings" })).toHaveCount(0);
  await back.click();
  await expect(page).toHaveURL((url) => url.pathname + url.search === viewer);
  await expect(card).toBeVisible();

  // The way back undid the entry that Open billing pushed, so Forward is the
  // route again, which still goes back to the viewer page.
  await page.goForward();
  await expect(page).toHaveURL((url) => url.pathname === billing);
  await expect(back).toHaveAttribute("href", viewer);
});
