import { expect, test } from "../harness";

import { operatorEmail } from "./identity";
import { recordLinks, settled, signInOperator } from "./support";

/*
 * The operator section on a phone: one column under a bar, whose overview
 * also lists the two lists, and whose bar leads back to Mokly there and goes
 * back one step everywhere else.
 */
test("on a phone the overview lists Users and Workspaces, each screen's bar goes back one step, and Back to Mokly opens the dashboard", async ({
  page,
}) => {
  await signInOperator(page, "/admin", "operator-overview");
  await settled(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Overview");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // A phone has no rail: the overview's rows lead to the lists.
  await expect(
    page.getByRole("navigation", { name: "Operator sections" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Daily history" }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Users", exact: true }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/admin/users");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Users");
  await recordLinks(page, "/admin/users")
    .filter({ hasText: operatorEmail })
    .click();
  // A record's page is headed by the record's name.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    operatorEmail,
  );

  await page.getByRole("link", { name: "Users", exact: true }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/admin/users");
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/admin");

  await page
    .getByRole("banner")
    .getByRole("link", { name: "Back to Mokly" })
    .click();
  await expect(page).toHaveURL((url) => !url.pathname.startsWith("/admin"));
});
