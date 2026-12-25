import { expect } from "@playwright/test";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";

import { test } from "./browser_test.js";
import type {} from "./viewer_harness.js";
import { canvasFrame } from "./workspace_actions.js";

test("a page selects its text with a host key that has no tab, and with a held one", async ({
  page,
}) => {
  const fixture = await viewerFixture({
    body: "<p>Frame text</p><button>Frame action</button>",
  });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(fixture.host.url);
    await page.waitForFunction(() => Boolean(window.viewerHarness));
    await page.evaluate(() => {
      const host = window.viewerHarness.start("one", {
        cross: true,
        hostKeys: [
          {
            id: "agent",
            key: "Ctrl+a",
            label: "Agent",
            tab: "agent",
            frames: true,
          },
        ],
        responsive: true,
      });
      // The command leaves focus in the frame, so the held key stays there.
      let runs = 0;
      host.props.hostKeys = host.props.hostKeys!.map((key) => ({
        ...key,
        run: () => (document.title = `Runs: ${++runs}`),
      }));
      host.render();
    });
    const frame = page.locator(canvasFrame("mobile"));
    await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
    const button = frame
      .contentFrame()
      .getByRole("button", { name: "Frame action" });
    const selected = () =>
      button.evaluate((element) =>
        element.ownerDocument.getSelection()!.toString().trim(),
      );
    const sheet = page.getByRole("dialog", { name: "Keyboard shortcuts" });
    // The frame forwards keys once the sheet opens.
    await button.press("Control+Shift+Slash");
    await expect(sheet).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await button.press("Control+a");
    await expect.poll(selected).toContain("Frame text");

    // Observe the frame's received list before the next keydown.
    await button.evaluate((element) => {
      const doc = element.ownerDocument;
      doc.getSelection()!.removeAllRanges();
      doc.defaultView!.addEventListener("message", ({ data }) => {
        if (typeof data !== "string") return;
        const message: { type: string; keys?: string[] } = JSON.parse(data);
        if (message.type === "canvas-keys")
          element.setAttribute(
            "data-agent-key",
            String(message.keys?.includes("Ctrl+a")),
          );
      });
    });
    await page.evaluate(() => {
      const host = window.viewerHarness.get("one");
      host.props.slots = {
        hostTabs: [
          window.viewerHarness.hostTab({
            id: "agent",
            label: "Agent",
            content: "fill",
          }),
        ],
      };
      host.render();
    });
    await expect(button).toHaveAttribute("data-agent-key", "true");
    await button.focus();
    await page.keyboard.down("Control");
    await page.keyboard.down("a");
    await expect(page).toHaveTitle("Runs: 1");
    expect(await selected()).toBe("");
    await page.keyboard.down("a");
    await expect.poll(selected).toContain("Frame text");
    await page.keyboard.up("a");
    await page.keyboard.up("Control");
    // Reports arrive in order, so the sheet opens after the repeat's report.
    await button.press("Control+Shift+Slash");
    await expect(sheet).toBeVisible();
    await expect(page).toHaveTitle("Runs: 1");

    await page.evaluate(() => {
      const host = window.viewerHarness.get("one");
      host.props.slots = {};
      host.render();
    });
    await expect(button).toHaveAttribute("data-agent-key", "false");
  } finally {
    await fixture.close();
  }
});
