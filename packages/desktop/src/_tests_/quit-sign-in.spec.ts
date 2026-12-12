import { expect } from "@playwright/test";

import { freshEmail } from "../../../app/src/_tests_/harness";
import { apiOrigin, appOrigin } from "../../../app/src/_tests_/origins";

import { browserReturn, startSignIn } from "./desktop-sign-in";
import { test } from "./profile-run";
import { deliverHandoff, signedInEmail } from "./shell";

test("quitting revokes a login whose refresh token cannot be saved", async ({
  page: browser,
  shell,
}) => {
  const electron = await shell.open();
  const page = await electron.firstWindow();
  await electron.evaluate(({ safeStorage }) => {
    safeStorage.isEncryptionAvailable = () => false;
  });
  const { approval } = await startSignIn(electron, page);
  const email = freshEmail("desktop-quit");
  const address = await browserReturn(browser, email, approval);
  await deliverHandoff(electron, address);
  await expect(
    page.getByRole("heading", { name: "Create a workspace" }),
  ).toBeVisible();
  expect(await signedInEmail(page, apiOrigin)).toBe(email);

  await browser.goto(appOrigin + "/new?settings=signed-in-apps");
  await expect(browser.getByText("Mokly app", { exact: true })).toBeVisible();
  await electron.close();
  await browser.reload();
  await expect(browser.getByText("No signed-in apps")).toBeVisible();
});
