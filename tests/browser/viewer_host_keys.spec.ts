import { expect } from "@playwright/test";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";

import { test } from "./browser_test.js";
import { inFrame, LIVE_SANDBOX, untilLive } from "./frame_address.js";
import { browseTab, dockButton } from "./panel_parts.js";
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
    await browseTab(page)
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
    await dockButton(page, "Fit").press("a");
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
        hostKeys: [
          {
            id: "agent",
            key: "a",
            label: "Agent",
            tab: "agent",
            frames: true,
          },
        ],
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
    // The live runtime replaces the page's body, so the test marks the
    // button of the live page.
    await untilLive(frame);
    const button = frame
      .contentFrame()
      .getByRole("button", { name: "Frame action" });
    const browse = page.getByRole("tab", { name: "Browse", exact: true });
    const agent = page.getByRole("tab", { name: "Agent", exact: true });
    await button.press("a");
    await expect(agent).toHaveAttribute("aria-selected", "true");
    await browse.click();
    await expect(browse).toHaveAttribute("aria-selected", "true");
    // A host tab follows Inspect's rules, so its frames show static
    // documents, and the Browse tab runs the page live again.
    await expect(frame).toHaveAttribute("sandbox", LIVE_SANDBOX);
    await untilLive(frame);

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
        if (event.key !== "a") return;
        element.setAttribute(
          "data-letter-prevented",
          String(event.defaultPrevented),
        );
        // The last press opens a host tab, whose static document replaces
        // this page, so the frame's origin keeps the answer.
        win.localStorage.setItem(
          "letter-prevented",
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
    await expect
      .poll(() =>
        inFrame(
          frame,
          () => localStorage.getItem("letter-prevented"),
          undefined,
        ).catch(() => null),
      )
      .toBe("true");
  } finally {
    await fixture.close();
  }
});

test("a cross-origin page keeps an unmarked host key, and runs a marked one only with focus in its frame", async ({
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
      window.viewerHarness.start("one", {
        cross: true,
        hostTabs: [
          { id: "agent", label: "Agent", content: "fill" },
          { id: "notes", label: "Notes", content: "fill" },
        ],
        hostKeys: [
          {
            id: "agent",
            key: "a",
            label: "Agent",
            tab: "agent",
            frames: true,
          },
          { id: "notes", key: "w", label: "Notes", tab: "notes" },
        ],
        responsive: true,
      });
    });
    const frame = page.locator(canvasFrame("mobile"));
    await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
    // The live runtime replaces the page's body, so the test marks the
    // button of the live page.
    await untilLive(frame);
    const button = frame
      .contentFrame()
      .getByRole("button", { name: "Frame action" });
    await button.evaluate((element) => {
      const win = element.ownerDocument.defaultView!;
      win.addEventListener("keydown", (event) => {
        element.setAttribute(
          `data-prevented-${event.key}`,
          String(event.defaultPrevented),
        );
      });
    });
    const browse = page.getByRole("tab", { name: "Browse", exact: true });
    const inspect = page.getByRole("tab", { name: "Inspect", exact: true });
    // The page's own script presses keys while focus is in the shell.
    await browse.click();
    await button.evaluate((element) => {
      for (const key of ["a", "i"])
        element.dispatchEvent(
          new KeyboardEvent("keydown", {
            bubbles: true,
            cancelable: true,
            code: `Key${key.toUpperCase()}`,
            key,
          }),
        );
    });
    await expect(button).toHaveAttribute("data-prevented-i", "true");
    await button.press("w");
    await expect(button).toHaveAttribute("data-prevented-w", "false");
    // Messages arrive in order, so this key answers for those before it.
    await button.press("Control+Shift+Slash");
    await expect(
      page.getByRole("dialog", { name: "Keyboard shortcuts" }),
    ).toBeVisible();
    await expect(browse).toHaveAttribute("aria-selected", "true");
    await expect(inspect).toHaveAttribute("aria-selected", "false");
    await page.keyboard.press("Escape");
    await button.press("a");
    await expect(
      page.getByRole("tab", { name: "Agent", exact: true }),
    ).toHaveAttribute("aria-selected", "true");
    // A host tab follows Inspect's rules, so its frames load their static
    // documents, which load before the fixture's servers stop.
    await expect(frame).not.toHaveAttribute("sandbox", LIVE_SANDBOX);
    await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  } finally {
    await fixture.close();
  }
});
