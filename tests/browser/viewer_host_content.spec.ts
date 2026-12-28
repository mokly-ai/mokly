import { expect } from "@playwright/test";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";

import { test } from "./browser_test.js";

import type {} from "./viewer_harness.js";

let fixture: Awaited<ReturnType<typeof viewerFixture>>;

test.beforeAll(async () => {
  fixture = await viewerFixture();
});

test.afterAll(async () => {
  await fixture?.close();
});

/**
 * Host markup: ordinary elements, and class names that package rules also
 * use, such as the comparison pane's `mb-pane-missing` and `mb-viewport`.
 */
const HOST_MARKUP =
  '<div class="host-content" data-host-content=""><a class="mb-pane-missing" href="#host">Host link</a><p class="mb-pane-label">Host text</p><h2 class="mb-pane">Host title</h2><span class="mb-viewport mb-viewport-box"><i>Host i</i></span><button class="mb-viewport-spacer" type="button">Host button</button><input aria-label="Host field"><iframe title="Host frame"></iframe></div>';

test("no viewer rule matches the host page or host slot content", async ({
  page,
}) => {
  await page.goto(fixture.host.url);
  await page.waitForFunction(() => Boolean(window.viewerHarness));
  await page.evaluate((markup) => {
    document.body.insertAdjacentHTML("afterbegin", markup);
    window.viewerHarness.start("one", { slots: true });
  }, HOST_MARKUP);
  const root = page.locator("#one .mbk[data-mokly-shell]");
  await expect(root).toBeVisible();
  await page.evaluate((markup) => {
    for (const slot of document.querySelectorAll("#one [data-mokly-slot]"))
      slot.insertAdjacentHTML("beforeend", markup);
  }, HOST_MARKUP);
  // The browser's own styles stay on host content in a Light root: a host
  // link keeps the link colour, and a host paragraph keeps its margin.
  const link = page.locator(
    '#one [data-mokly-slot="sidePanel"] a.mb-pane-missing',
  );
  await expect(link).toHaveCSS("color", "rgb(0, 0, 238)");
  await expect(link).toHaveCSS("box-sizing", "content-box");
  await expect(
    page.locator('#one [data-mokly-slot="sidePanel"] p.mb-pane-label'),
  ).not.toHaveCSS("margin-top", "0px");
  await page.evaluate(() => {
    // Every mark of the root at once, so a rule that applies only while one
    // holds also meets the host content.
    const shell = document.querySelector("#one .mbk[data-mokly-shell]")!;
    shell.classList.add("mbk-nav-resizing");
    shell.setAttribute("data-mokly-theme", "dark");
    shell.setAttribute("data-mokly-color-scheme", "dark");
    shell.setAttribute("data-drawer", "open");
  });
  const report = await page.evaluate(() => {
    const sheet = [...document.styleSheets].find((candidate) =>
      candidate.href?.endsWith("/viewer.css"),
    )!;
    const rules: CSSStyleRule[] = [];
    const collect = (list: CSSRuleList) => {
      for (const rule of list)
        if (rule instanceof CSSStyleRule) rules.push(rule);
        else if ("cssRules" in rule) collect(rule.cssRules as CSSRuleList);
    };
    collect(sheet.cssRules);
    // A rule of a pseudo-element styles its originating element's content.
    const subjects = rules.map((rule) =>
      rule.selectorText.replace(/::[\w-]+(?:\([^)]*\))?/gu, ""),
    );
    const host = [
      ...document.querySelectorAll(
        "[data-host-content], [data-host-content] *, [data-mokly-slot] > :not([data-host-content])",
      ),
    ];
    const matches: string[] = [];
    for (const element of host)
      subjects.forEach((subject, index) => {
        if (subject.trim() && element.matches(subject))
          matches.push(
            `${element.outerHTML.slice(0, 60)} <- ${rules[index]!.selectorText}`,
          );
      });
    return {
      rules: rules.length,
      checked: host.length,
      slotted: document.querySelectorAll(
        "#one [data-mokly-slot] [data-host-content]",
      ).length,
      matches,
    };
  });
  expect(report.rules).toBeGreaterThan(400);
  expect(report.slotted).toBe(9);
  expect(report.checked).toBeGreaterThan(80);
  expect(report.matches).toEqual([]);
});

test.describe("on a phone", () => {
  // A touch screen leaves the Keyboard shortcuts button out of the dock.
  test.use({ hasTouch: true, viewport: { width: 320, height: 900 } });

  test("a host tab's long label ends in an ellipsis in the dock, so Fit stays on a narrow phone", async ({
    page,
  }) => {
    await page.goto(fixture.host.url);
    await page.waitForFunction(() => Boolean(window.viewerHarness));
    // A rule of the host page for its own elements wraps no label.
    await page.addStyleTag({ content: "span { white-space: normal; }" });
    const dock = page
      .locator("#one")
      .getByRole("group", { name: "Canvas controls" });
    /** Name the host's tab `label`, and read its control in the dock. */
    const control = async (label: string) => {
      await page.evaluate((name) => {
        const { get, hostTab, start } = window.viewerHarness;
        const host = get("one") ?? start("one", { responsive: true });
        host.props.panelTab = "review";
        host.props.slots = {
          hostTabs: [hostTab({ id: "review", label: name, content: "fill" })],
        };
        host.render();
      }, label);
      // The control's name is the whole label, also while the dock cuts it.
      const button = dock.getByRole("button", { name: label, exact: true });
      await expect(button).toBeVisible();
      return button.getByText(label).evaluate((text) => ({
        cut: text.scrollWidth > text.clientWidth,
        inside: text.clientHeight <= text.parentElement!.clientHeight,
        overflow: getComputedStyle(text).textOverflow,
      }));
    };
    const long = "Accessibility review and approval";
    expect(await control(long)).toEqual({
      cut: true,
      inside: true,
      overflow: "ellipsis",
    });
    const fit = dock.getByRole("button", { name: "Fit", exact: true });
    await expect(fit).toBeInViewport({ ratio: 1 });
    // A label that fits keeps its whole width.
    expect(await control("Agent")).toMatchObject({ cut: false });
  });
});
