import { freshVerifier } from "./desktop-sign-in";
import { expect, freshEmail, open, signIn, test } from "./harness";
import { approvalAddress, exchangeCode } from "./oauth-support";
import { appOrigin } from "./origins";
import { expectScreenPolicy } from "./screen-policy";

/** The code page of this app, the CLI's redirect when it has no browser. */
const codePage = appOrigin + "/oauth/code";

test("Allow for a CLI without a browser opens the code page, whose address holds no code", async ({
  page,
}) => {
  await signIn(page, freshEmail("approve-code-page"));
  const { verifier, challenge } = freshVerifier();
  // A browser that will not copy, so the page has to say how to copy by hand.
  await page.addInitScript(() => {
    Object.defineProperty(window.navigator, "clipboard", {
      configurable: true,
      value: undefined,
    });
  });
  await open(page, approvalAddress(challenge, { redirect_uri: codePage }));
  await page.getByTestId("allow").click();
  await page.waitForURL((url) => url.pathname === "/oauth/code");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Paste this code into your terminal",
    }),
  ).toBeVisible();
  // The entry took the code off the address before the router started.
  expect(page.url()).toBe(codePage);
  const code = (await page.locator(".fo-secret").textContent()) ?? "";
  expect(/^[0-9a-f]{64}$/.test(code), "the page shows one code").toBe(true);
  await expect(page.locator(".fo-account-detail")).toHaveText(
    "Use it only where you ran mokly login.",
  );
  // The page reads nothing, so its header names nobody.
  await expect(page.locator(".fo-account-header")).toHaveText("");
  await expect(page).toHaveTitle("Paste this code into your terminal · Mokly");
  await expectScreenPolicy(page, "the code page");

  const copy = page.getByTestId("copy-code");
  await copy.click();
  await expect(copy).toHaveText("Copy code");
  await expect(page.getByRole("alert")).toHaveText(
    "Copying didn’t work here. Select the code above and copy it.",
  );
  // Nothing was sent, so there is no reference to disclose.
  await expect(page.locator("details")).toHaveCount(0);
  await expect(page.locator(".fo-secret")).toHaveText(code);

  // The code is the one the terminal exchanges.
  expect((await exchangeCode(page, code, verifier, codePage)).status).toBe(200);
  // No address holds the code, so the same page loaded again has none.
  await page.reload();
  await expect(
    page.getByRole("heading", { level: 1, name: "This link isn’t valid" }),
  ).toBeVisible();
});

test("an address without a code shows the invalid state", async ({ page }) => {
  for (const address of [
    "/oauth/code",
    "/oauth/code?error=access_denied&state=cli-state",
  ]) {
    await open(page, address);
    await expect(
      page.getByRole("heading", { level: 1, name: "This link isn’t valid" }),
    ).toBeVisible();
    await expect(page.getByRole("alert")).toContainText(
      "Run mokly login again.",
    );
    await expect(page.locator("main").getByRole("button")).toHaveCount(0);
    expect(page.url(), address).toBe(codePage);
    await expectScreenPolicy(page, address);
  }
});
