import { freshVerifier } from "../desktop-sign-in";
import { expect, freshEmail, open, openDialog, signIn, test } from "../harness";
import { approvalAddress, listenOnLoopback, loopback } from "../oauth-support";

import { chooseRevoke } from "./keys";

test("an allowed CLI is listed with its device and access, and Revoke signs it out", async ({
  page,
}) => {
  await signIn(page, freshEmail("signed-in-apps"));
  const { challenge } = freshVerifier();
  await listenOnLoopback(page);
  await open(page, approvalAddress(challenge));
  await page.getByTestId("allow").click();
  await page.waitForURL((url) => url.origin === new URL(loopback).origin);

  await openDialog(page, "/new?settings=signed-in-apps");
  const row = page.locator(".fo-note").filter({ hasText: "Mokly CLI" });
  await expect(row.locator(".fo-note-title")).toHaveText("Mokly CLI");
  await expect(row).toContainText("spec-laptop");
  await expect(row).toContainText(
    "Projects: read · Publications: read and publish",
  );
  await expect(row).toContainText("Not used yet");
  // A browser runs on its session, which is no sign-in of this list.
  await expect(page.getByText("This app")).toHaveCount(0);

  await chooseRevoke(page, "Mokly CLI on spec-laptop");
  await expect(
    page.getByText("It stops working until you sign it in again."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Revoke Mokly CLI" }).click();
  await expect(page.getByText("No signed-in apps")).toBeVisible();
});
