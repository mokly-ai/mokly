import { type Locator, type Page, expect, test } from "@playwright/test";

import { SITE_PATHS } from "../../src/navigation.js";

/**
 * The home hero's selected heading layer and the spread under it, in a real
 * browser: the layer's size tag and type badge show the rendered values of
 * docs/protocol/cloud/site-design-pages.md and follow the layout, the heading
 * takes one line on the desktop and two on a phone, the spread stays out of
 * the accessibility tree and the focus order, and without script no measured
 * value shows. The load motion moves only decorations, and reduced motion
 * shows the finished hero at once. The measured parts are depictions with no
 * role, so the spec finds them by their classes.
 */

/** Runs a test in the desktop projects only. */
const DESKTOP = { tag: "@desktop" };

/** Runs a test in the mobile projects only. */
const MOBILE = { tag: "@mobile" };

/** The heading of the hero, which the layer selects. */
function heading(page: Page): Locator {
  return page.getByRole("heading", { level: 1 });
}

/** The measured parts of the heading layer. */
function layer(page: Page): Record<"badge" | "size", Locator> {
  const selection = page.locator(".site-home-title-sel");
  return {
    badge: selection.locator(".site-sel-badge"),
    size: selection.locator(".site-sel-size"),
  };
}

/** The spread of the depicted demo app under the hero. */
function spread(page: Page): Locator {
  return page.locator(".site-home-spread");
}

/**
 * Opens the home once its fonts have loaded, so the heading has its final
 * box. The fonts' readiness is a state the page reports only to script.
 */
async function openHome(page: Page): Promise<void> {
  await page.goto(SITE_PATHS.home);
  await page.evaluate(() => document.fonts.ready.then(() => true));
}

/** The size that a tag of the heading must read: its box, rounded. */
async function renderedSize(page: Page): Promise<string> {
  const box = await heading(page).boundingBox();
  if (box === null) throw new Error("the heading has no box");
  return `${Math.round(box.width)} × ${Math.round(box.height)}`;
}

/** The space between the foot of the heading and the top of the lead. */
async function gapToLead(page: Page): Promise<number> {
  const title = await heading(page).boundingBox();
  const lead = await page.locator(".site-hero-lead").boundingBox();
  if (title === null || lead === null) throw new Error("a part has no box");
  return Math.round(lead.y - title.y - title.height);
}

/**
 * The number of lines that the heading's text takes. Playwright counts no
 * lines, so the spec reads the line boxes of the heading's text.
 */
async function lines(page: Page): Promise<number> {
  return heading(page).evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const tops = [...range.getClientRects()].map((rect) => rect.top);
    return new Set(tops.map(Math.round)).size;
  });
}

test(
  "the heading layer reads its rendered size and its type, 60px above the lead",
  DESKTOP,
  async ({ page }) => {
    await openHome(page);
    const { badge, size } = layer(page);
    await expect.poll(() => lines(page)).toBe(1);
    await expect(size).toHaveText(await renderedSize(page));
    await expect(badge).toHaveText("Geist Semibold 162");
    expect(await gapToLead(page)).toBe(60);
  },
);

test(
  "the heading layer's size tag follows a window resize",
  DESKTOP,
  async ({ page }) => {
    await openHome(page);
    const { size } = layer(page);
    const wide = await renderedSize(page);
    await expect(size).toHaveText(wide);
    await page.setViewportSize({ width: 1200, height: 900 });
    const narrower = await renderedSize(page);
    expect(narrower).not.toBe(wide);
    await expect(size).toHaveText(narrower);
  },
);

test(
  "a phone sets the heading on two lines, 52px above the lead, with no type badge",
  MOBILE,
  async ({ page }) => {
    await openHome(page);
    const { badge } = layer(page);
    await expect.poll(() => lines(page)).toBe(2);
    expect(await gapToLead(page)).toBe(52);
    await expect(badge).toHaveCount(1);
    await expect(badge).toBeHidden();
  },
);

test(
  "the spread is hidden from assistive technology and takes no focus",
  DESKTOP,
  async ({ page }) => {
    await openHome(page);
    await expect(spread(page)).toBeVisible();
    await expect(spread(page)).toHaveAttribute("aria-hidden", "true");
    // The spread follows the hero's last action, so the next Tab skips it.
    const download = page
      .getByRole("main")
      .getByRole("link", { name: "Download for Mac" });
    await download.focus();
    await page.keyboard.press("Tab");
    await expect(download).not.toBeFocused();
    await expect(spread(page).locator(":focus")).toHaveCount(0);
  },
);

test(
  "on load the heading and the lead never start hidden",
  DESKTOP,
  async ({ page }) => {
    await page.goto(SITE_PATHS.home);
    // Read once at load, while the decorations still move: motion has no
    // other handle. No animation holds the heading, the lead or a box around
    // either of them.
    const holding = await page.locator("#hero").evaluate((hero) => {
      const parts = [
        hero.querySelector("h1"),
        hero.querySelector(".site-hero-lead"),
      ];
      return hero.getAnimations({ subtree: true }).filter((animation) => {
        const target =
          animation.effect instanceof KeyframeEffect
            ? animation.effect.target
            : null;
        return parts.some((part) => part !== null && target?.contains(part));
      }).length;
    });
    expect(holding).toBe(0);
  },
);

test.describe("under reduced motion", DESKTOP, () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("the hero shows its finished state at once", async ({ page }) => {
    await openHome(page);
    const moving = await page
      .locator("#hero")
      .evaluate((hero) => hero.getAnimations({ subtree: true }).length);
    expect(moving).toBe(0);
  });
});

test.describe("without script", DESKTOP, () => {
  test.use({ javaScriptEnabled: false });

  test("the heading layer shows no measured size or type", async ({ page }) => {
    await page.goto(SITE_PATHS.home);
    await expect(heading(page)).toBeVisible();
    for (const [name, part] of Object.entries(layer(page))) {
      await expect(part, name).toHaveCount(1);
      await expect(part, name).toBeHidden();
    }
  });
});
