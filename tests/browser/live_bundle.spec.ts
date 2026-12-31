import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { liveHost } from "./live_bundle_fixture.js";

test("the live render replaces the static view after commit and restores it on failure", async ({
  page,
}) => {
  const host = await liveHost();
  try {
    await page.goto(host.url);
    const flags = page.locator("html");
    const heading = page.getByRole("heading", {
      name: "Saved props: mobile/dark",
    });
    const monitor = page.getByRole("img", { name: "Monitor", exact: true });
    const staticMode = page.getByText("Effect did not run");
    const start = page.getByRole("button", { name: "Start" });
    const main = page.getByRole("main");
    await expect(staticMode).toBeVisible();
    await expect(main).toHaveCSS("border-top-color", "rgb(12, 34, 56)");
    await expect(monitor).toHaveAttribute("src", host.assetUrl);
    await expect(heading.locator("..")).toHaveClass(host.className);
    await start.click();
    await expect(flags).toHaveAttribute("data-state", "pending");
    await expect(staticMode).toBeVisible();
    await page.getByRole("button", { name: "Release" }).click();
    await expect(flags).toHaveAttribute("data-state", "ready");
    await expect(flags).toHaveAttribute("data-painted", "ready");
    await expect(flags).toHaveAttribute("data-replacements", "1");
    await expect(flags).not.toHaveAttribute("data-empty-body", "yes");
    await expect(start).toHaveCount(0);
    await expect(page).toHaveTitle("Static frame title");
    await expect(
      page.locator("head > template[data-mokly-live-map]"),
    ).toHaveCount(1);
    expect(await page.locator("body").innerHTML()).not.toContain(
      "mokly-ignore:",
    );
    const rendered = page.getByRole("region", { name: "Wide scene" });
    await expect(rendered.getByText("Effect ran")).toBeVisible();
    await expect(rendered.getByText("Layout saw the live body")).toBeVisible();
    await expect(rendered.getByText("Saved slot")).toBeVisible();
    await expect(rendered.getByText("production")).toBeVisible();
    await expect(rendered.getByText("<b>React server peer</b>")).toBeVisible();
    await expect(main).toHaveCSS("border-top-color", "rgb(12, 34, 56)");
    await expect(heading).toHaveCSS("color", "rgb(128, 0, 128)");
    await expect(heading.locator("..")).toHaveClass(host.className);
    await expect(monitor).toHaveAttribute("src", host.assetUrl);
    await expect(
      page.getByRole("img", { name: "CommonJS monitor" }),
    ).toHaveAttribute("src", host.assetUrl);

    await rendered.getByRole("button", { name: "Open links" }).click();
    const menu = page.getByRole("navigation", { name: "Live menu" });
    const link = menu.getByRole("link", { name: "Open target" });
    await expect(link).toHaveAttribute(
      "href",
      "../../target/index.mobile.html#Anchor",
    );
    await expect(link).toHaveAttribute(
      "data-mokly-link",
      "group/target#Anchor",
    );
    await expect(link).toHaveAttribute("data-mokly-target", "_blank");
    expect(await link.getAttribute("data-mokly-frame-probe-link")).toBeNull();
    const direct = rendered.getByRole("link", { name: "Open definition" });
    await expect(direct).toHaveAttribute(
      "href",
      "../../target/index.mobile.html#Anchor",
    );
    await expect(direct).toHaveAttribute(
      "data-mokly-link",
      "group/target#Anchor",
    );
    await expect(
      rendered.getByRole("link", { name: "Open control" }),
    ).toHaveAttribute("data-mokly-link", "group/target");
    const composite = rendered.getByRole("link", { name: "Open composite" });
    await expect(composite).toHaveAttribute(
      "href",
      "../../target/index.mobile.html",
    );
    await composite.focus();
    await expect(composite).toBeFocused();
    const toggle = rendered.getByRole("button", { name: "Toggle controls" });
    await toggle.click();
    await expect(composite).toHaveCount(0);
    await expect(
      rendered.getByRole("button", { name: "Open composite" }),
    ).toBeDisabled();
    await toggle.click();
    await expect(composite).toHaveAttribute("data-mokly-link", "group/target");
    for (const [name, href] of [
      ["Open portable link", "../../target/index.mobile.html#%C3%A9"],
      ["Open unmarked link", "../../target/index.mobile.html"],
    ] as const) {
      const unmarked = rendered.getByRole("link", { name });
      await expect(unmarked).toHaveAttribute("href", href);
      await expect(unmarked).not.toHaveAttribute("data-mokly-link");
    }
    await rendered.getByRole("button", { name: "Fail the view" }).click();
    await expect(flags).toHaveAttribute("data-state", "failed");
    await expect(flags).toHaveAttribute("data-painted", "failed");
    await expect(flags).toHaveAttribute("data-original", "true");
    await expect(flags).not.toHaveAttribute("data-empty-body", "yes");
    await expect(menu).toHaveCount(0);
    await expect(start).toBeVisible();
    await expect(staticMode).toBeVisible();
    await expectStaticLink(page);
  } finally {
    await host.close();
  }
});

test("a rejected first live render leaves the original static view in place", async ({
  page,
}) => {
  const host = await liveHost(true);
  try {
    await page.goto(host.url);
    const start = page.getByRole("button", { name: "Start" });
    await start.click();
    const flags = page.locator("html");
    await expect(flags).toHaveAttribute("data-state", "failed");
    await expect(flags).toHaveAttribute("data-painted", "failed");
    await expect(flags).toHaveAttribute("data-error", "Error: The view failed");
    await expect(flags).toHaveAttribute("data-original", "true");
    await expect(flags).not.toHaveAttribute("data-replacements");
    await expect(flags).not.toHaveAttribute("data-static-removed");
    await expect(page.getByText("Effect did not run")).toBeVisible();
    await expectStaticLink(page);
  } finally {
    await host.close();
  }
});

async function expectStaticLink(page: Page) {
  const link = page.getByRole("link", { name: "Static target" });
  await expect(link).toHaveAttribute(
    "href",
    "../../target/index.mobile.html#Anchor",
  );
  await expect(link).toHaveAttribute("data-mokly-link", "group/target#Anchor");
  await expect(link).toHaveAttribute("data-mokly-target", "_blank");
}
