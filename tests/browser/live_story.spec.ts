import { expect, test } from "@playwright/test";

import { liveStoryHost } from "./live_story_fixture.js";

for (const vite of [true, false]) {
  test(`${vite ? "Next Storybook on Vite" : "Storybook on esbuild"} runs its saved view in Chromium`, async ({
    page,
  }) => {
    const host = await liveStoryHost(vite);
    try {
      await page.goto(host.primary);
      const label = [
        "saved hooked",
        "mapped tone/false/false",
        "mobile",
        "dark",
        ...(vite
          ? [
              "mocked session",
              "undefined",
              "/fixture",
              "consumer Vite plugin",
              "storyenv/viteenv",
            ]
          : ["real session", "original", "no router", "esbuild", "plain"]),
      ].join("|");
      const card = page.locator("body > section > article");
      const before = page.getByRole("button", { name: "Start" });
      const icon = page.getByRole("img", { name: "Card icon" });
      await expect(card).toContainText(label);
      await expect(icon).toHaveAttribute("src", "../assets/card.svg");
      await before.click();
      const flags = page.locator("html");
      await expect(flags).toHaveAttribute("data-state", "ready");
      await expect(card).toContainText(label);
      await expect(
        page.getByRole("region", { name: "dark language" }),
      ).toBeVisible();
      await expect(card).toHaveCSS("color", "rgb(23, 45, 67)");
      await expect(icon).toHaveAttribute("src", "../assets/card.svg");
      await expect(icon).toHaveJSProperty("naturalWidth", 8);
      await expect(before).toHaveCount(0);
      await page.getByRole("button", { name: "Count 0" }).click();
      await expect(page.getByRole("button", { name: "Count 1" })).toBeVisible();
      const link = page.getByRole("link", { name: "Visit target" });
      await expect(link).toHaveAttribute("href", `${host.href}#Example`);
      await expect(link).toHaveAttribute("data-mokly-link", "target#Example");
      await page.goto(host.after);
      expect(await page.evaluate(() => localStorage.getItem("cleanup"))).toBe(
        "story/preview/all",
      );
      await page.goto(host.broken);
      await page.evaluate(() => localStorage.removeItem("cleanup"));
      await before.click();
      await expect(flags).toHaveAttribute("data-state", "failed");
      await expect(flags).toHaveAttribute(
        "data-error",
        "Error: The story failed",
      );
      await expect(flags).toHaveAttribute("data-original", "true");
      await expect(page.getByText("Static story fallback")).toBeVisible();
      expect(await page.evaluate(() => localStorage.getItem("cleanup"))).toBe(
        "preview/all",
      );
    } finally {
      await host.close();
    }
  });
}
