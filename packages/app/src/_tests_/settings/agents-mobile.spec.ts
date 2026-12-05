import { expect, freshEmail, open, signIn, test } from "../harness";
import { currentUserId } from "../members";
import { pressWrite } from "../writes";

import { claudeRow, connectModal, refuseLogin } from "./agent-logins";

/**
 * On a compact surface the member's own Agents pane is a full-screen layer at
 * its durable route. A refused login's row has no room beside its badge, so
 * Replace stands under the kind and the menu keeps the row's end.
 */
test("a phone's refused row puts Replace under the kind, which reopens Connect on it", async ({
  page,
}) => {
  await signIn(page, freshEmail("agents-phone"));
  const userId = await currentUserId(page);
  await open(page, "/settings/agents");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { level: 1, name: "Agents" }),
  ).toBeVisible();

  const row = claudeRow(page);
  await row.getByRole("button", { name: "Connect Claude" }).click();
  const sheet = connectModal(page);
  await sheet
    .getByLabel("Subscription token", { exact: true })
    .fill("phone-subscription-token");
  await pressWrite(
    page,
    sheet.getByTestId("connect-agent-login"),
    "PUT",
    "/v1/account/agent-logins/claude",
  );
  await expect(sheet).toHaveCount(0);
  await expect(row).toContainText("Subscription");

  refuseLogin({ userId });
  await open(page, "/settings/agents");
  await expect(row).toContainText("Stopped working");
  const kind = (await row
    .getByText("Subscription", { exact: true })
    .boundingBox())!;
  const replace = row.getByRole("button", { name: "Replace Claude" });
  const at = (await replace.boundingBox())!;
  const menu = (await row
    .getByRole("button", { name: "Actions for Claude" })
    .boundingBox())!;
  expect(at.y).toBeGreaterThanOrEqual(kind.y + kind.height);
  expect(menu.x).toBeGreaterThan(at.x + at.width);

  await replace.click();
  await expect(
    connectModal(page).getByRole("radio", { name: "Subscription" }),
  ).toBeChecked();
});
