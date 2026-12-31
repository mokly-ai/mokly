import { expect, test } from "@playwright/test";

import { liveStoryHost } from "./live_story_fixture.js";

for (const [name, setup] of [
  ["Next Storybook on Vite", "nextjs-vite"],
  ["React Storybook on Vite", "react-vite"],
  ["Storybook on esbuild", "esbuild"],
] as const) {
  test(`${name} runs its saved view after sidecar restore in Chromium`, async ({
    page,
  }) => {
    const host = await liveStoryHost(setup);
    try {
      await page.goto(host.primary);
      const label = [
        "saved hooked",
        "mapped tone/false/false",
        "mobile",
        "dark",
        "dark language",
        ...(setup !== "esbuild"
          ? [
              "mocked session",
              "undefined",
              setup === "nextjs-vite" ? "/fixture" : "no router",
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
      const region = page.getByRole("region", { name: "dark language" });
      await expect(region).toBeVisible();
      await expect(region).toHaveCSS("background-color", "rgb(19, 39, 59)");
      await expect(card).toHaveCSS("color", "rgb(23, 45, 67)");
      await expect(icon).toHaveAttribute("src", "../assets/card.svg");
      await expect(icon).toHaveJSProperty("naturalWidth", 8);
      await expect(before).toHaveCount(0);
      await page.getByRole("button", { name: "Count 0" }).click();
      const count = page.getByRole("button", { name: "Count 1" });
      await expect(count).toBeVisible();
      await expect(count).toHaveCSS("border-top-color", "rgb(41, 61, 81)");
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
