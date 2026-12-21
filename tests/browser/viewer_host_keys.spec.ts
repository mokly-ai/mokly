import { expect } from "@playwright/test";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";

import { test } from "./browser_test.js";
import type {} from "./viewer_harness.js";
import { canvasFrame } from "./workspace_actions.js";

test("a host shortcut opens its tab from focus inside the embedded viewer", async ({
  page,
}) => {
  const fixture = await viewerFixture();
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(fixture.host.url);
    await page.waitForFunction(() => Boolean(window.viewerHarness));
    // The harness configures the host props before it mounts the viewer.
    await page.evaluate(() => {
      window.viewerHarness.start("one", {
        hostTabs: [{ id: "agent", label: "Agent", content: "fill" }],
        hostKeys: [
          { id: "agent", key: "a", label: "Open Agent", tab: "agent" },
        ],
        responsive: true,
      });
    });
    const browse = page.getByRole("tab", { name: "Browse", exact: true });
    const agent = page.getByRole("tab", { name: "Agent", exact: true });
    await expect(browse).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("a");
    await expect(browse).toHaveAttribute("aria-selected", "true");
    await page
      .getByRole("tabpanel", { name: "Browse" })
      .getByRole("checkbox", { name: /^Mobile/u })
      .press("a");
    await expect(agent).toHaveAttribute("aria-selected", "true");
    await expect(agent).toBeFocused();
    await expect(page.getByRole("tabpanel", { name: "Agent" })).toBeVisible();
    await expect(agent).toHaveAttribute("aria-keyshortcuts", "a");
    await agent.hover();
    await expect(page.getByText("A", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Keyboard shortcuts" }).click();
    const sheet = page.getByRole("dialog", { name: "Keyboard shortcuts" });
    await expect(sheet.getByRole("region", { name: "Project" })).toContainText(
      "Open Agent",
    );
  } finally {
    await fixture.close();
  }
});

test("a host shortcut that opens the compact panel moves focus from the dock to its tab", async ({
  page,
}) => {
  const fixture = await viewerFixture();
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(fixture.host.url);
    await page.waitForFunction(() => Boolean(window.viewerHarness));
    await page.evaluate(() => {
      window.viewerHarness.start("one", {
        hostTabs: [{ id: "agent", label: "Agent", content: "fill" }],
        hostKeys: [{ id: "agent", key: "a", label: "Agent", tab: "agent" }],
        responsive: true,
      });
    });
    const dock = page.getByRole("group", { name: "Canvas controls" });
    await dock.getByRole("button", { name: "Fit", exact: true }).press("a");
    const agent = page.getByRole("tab", { name: "Agent", exact: true });
    await expect(agent).toHaveAttribute("aria-selected", "true");
    await expect(agent).toBeFocused();
  } finally {
    await fixture.close();
  }
});

test("a cross-origin frame follows the viewer switch for host shortcuts", async ({
  page,
}) => {
  const fixture = await viewerFixture({
    body: "<button>Frame action</button>",
  });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(fixture.host.url);
    await page.waitForFunction(() => Boolean(window.viewerHarness));
    await page.evaluate(() => {
      const host = window.viewerHarness.start("one", {
        cross: true,
        hostTabs: [{ id: "agent", label: "Agent", content: "fill" }],
        hostKeys: [{ id: "agent", key: "a", label: "Agent", tab: "agent" }],
        responsive: true,
      });
      // This host controls the panel tab and accepts requests from the viewer.
      host.props.onPanelTabChange = (tab) => {
        host.props.panelTab = tab;
        host.render();
      };
      host.render();
    });
    const frame = page.locator(canvasFrame("mobile"));
    await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
    const button = frame
      .contentFrame()
      .getByRole("button", { name: "Frame action" });
    const browse = page.getByRole("tab", { name: "Browse", exact: true });
    const agent = page.getByRole("tab", { name: "Agent", exact: true });
    await button.press("a");
    await expect(agent).toHaveAttribute("aria-selected", "true");
    await browse.click();
    await expect(browse).toHaveAttribute("aria-selected", "true");

    // Observe the frame's received list before sending the next keydown.
    await button.evaluate((element) => {
      const win = element.ownerDocument.defaultView!;
      win.addEventListener("message", ({ data }) => {
        if (typeof data !== "string") return;
        const message: { type: string; keys?: string[] } = JSON.parse(data);
        if (message.type === "canvas-keys")
          element.setAttribute(
            "data-agent-key",
            String(message.keys?.includes("a")),
          );
      });
      win.addEventListener("keydown", (event) => {
        if (event.key === "a")
          element.setAttribute(
            "data-letter-prevented",
            String(event.defaultPrevented),
          );
      });
    });
    const sheet = page.getByRole("dialog", { name: "Keyboard shortcuts" });
    const toggle = sheet.getByRole("switch", { name: "Single-key shortcuts" });
    await page.getByRole("button", { name: "Keyboard shortcuts" }).click();
    await toggle.click();
    await expect(toggle).not.toBeChecked();
    await expect(button).toHaveAttribute("data-agent-key", "false");
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await button.press("a");
    await expect(button).toHaveAttribute("data-letter-prevented", "false");
    await button.press("Control+Shift+Slash");
    await expect(sheet).toBeVisible();
    await expect(browse).toHaveAttribute("aria-selected", "true");
    await toggle.click();
    await expect(button).toHaveAttribute("data-agent-key", "true");
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await button.press("a");
    await expect(agent).toHaveAttribute("aria-selected", "true");
    await expect(button).toHaveAttribute("data-letter-prevented", "true");
  } finally {
    await fixture.close();
  }
});
