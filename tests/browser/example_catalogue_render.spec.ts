import { expect, type APIRequestContext, type Page } from "@playwright/test";

import { type ComponentInstanceRecord } from "@mokly/model";
import { viewRoute } from "@mokly/viewer/data";

import { familyDetailPath } from "../../packages/viewer/src/catalogue/delivery_paths.js";
import { readDetailEntry } from "../helpers/detail_files.js";

import { test } from "./browser_test.js";
import {
  catalogueFileUrl,
  unexpectedDocumentScripts,
} from "./design_fixture.js";
import { documentFavicon } from "./document_error_allowance.js";
import {
  canvasFrame,
  expectFrameTakesInput,
  openPanelTab,
  setFrames,
} from "./workspace_actions.js";

const SETTINGS = "example/screens/workspace-settings";
const WELCOME = "example/screens/welcome";
const ACTION = "example/components/action";
const TOOLBAR = "example/components/toolbar";
const TOOLS = "example/components/settings-tools";

async function renderedUsage(request: APIRequestContext, path: string) {
  const response = await request.get(`/${familyDetailPath(path)}`);
  expect(response.ok(), path).toBe(true);
  const detail = readDetailEntry(await response.json(), path);
  expect(detail.views).not.toHaveLength(0);
  return detail.views.map(({ usage }) => {
    if (usage.status !== "ready")
      throw new Error(`${path}: ${usage.status} usage`);
    return usage.instances;
  });
}

async function expectScriptFreeDocument(page: Page, route: string) {
  await expect(page.locator(unexpectedDocumentScripts()), route).toHaveCount(0);
  const scriptAttributes = await page
    .locator("*")
    .evaluateAll((nodes) =>
      nodes.flatMap((node) =>
        [...node.attributes]
          .filter(
            ({ name, value }) =>
              /^on/iu.test(name) || /^\s*javascript:/iu.test(value),
          )
          .map(({ name }) => `${node.localName} ${name}`),
      ),
    );
  expect(scriptAttributes, route).toEqual([]);
}

test("nested and caller-owned demo instances keep their owners, props, and render order", async ({
  request,
}) => {
  for (const records of await renderedUsage(request, SETTINGS)) {
    const byKey = new Map(records.map((record) => [record.key, record]));
    const owner = (record?: ComponentInstanceRecord) =>
      record?.owner.kind === "instance"
        ? byKey.get(record.owner.instanceKey)
        : undefined;
    const actions = records
      .filter((record) => record.componentId === ACTION)
      .sort((a, b) => a.order - b.order);
    expect(actions.map(({ props }) => props)).toEqual([
      {
        destination: ["string", "details"],
        label: ["string", "Browse details"],
        tone: ["string", "primary"],
      },
      {
        destination: ["string", "welcome"],
        label: ["string", "Browse welcome"],
        tone: ["string", "secondary"],
      },
    ]);
    for (const action of actions) {
      const toolbar = owner(action);
      expect(toolbar?.componentId).toBe(TOOLBAR);
      expect(owner(toolbar)?.componentId).toBe(TOOLS);
      expect(owner(toolbar)?.owner.kind).toBe("entry");
    }
  }
  for (const records of await renderedUsage(request, WELCOME)) {
    const top = records
      .filter((record) => record.owner.kind === "entry")
      .sort((a, b) => a.order - b.order);
    expect(top.map(({ componentId, props }) => [componentId, props])).toEqual([
      [
        ACTION,
        {
          destination: ["string", "details"],
          label: ["string", "View details"],
          tone: ["string", "primary"],
        },
      ],
      [TOOLBAR, { title: ["string", "Workspace actions"] }],
    ]);
    for (const instance of top) expect(instance.owner.kind).toBe("entry");
  }
});

test("each served render links its own component sheets and needs no script", async ({
  page,
  allowBrowserError,
  baseURL,
}) => {
  documentFavicon(allowBrowserError, baseURL!);
  for (const [entry, usesToolbar] of [
    [TOOLS, false],
    [`${TOOLS}/search`, false],
    [`${TOOLS}/toolbar`, true],
  ] as const) {
    for (const viewport of ["mobile", "desktop"] as const) {
      for (const scheme of ["light", "dark"] as const) {
        const route = viewRoute(entry, viewport, scheme);
        await page.goto(catalogueFileUrl(route).href);
        const styles = await page
          .locator("link[rel=stylesheet]")
          .evaluateAll((links) =>
            links.map((link) =>
              new URL((link as HTMLLinkElement).href).pathname.split("/").pop(),
            ),
          );
        expect(styles, route).toEqual([
          "styles.css",
          ...(usesToolbar ? ["example-components.css"] : []),
          ...(scheme === "dark" ? ["styles-dark.css"] : []),
        ]);
        await expectScriptFreeDocument(page, route);
      }
    }
  }
  const guide = "example/workspace-guide/index.html";
  await page.goto(catalogueFileUrl(guide).href);
  await expectScriptFreeDocument(page, guide);
});

test("native controls act inside a sandboxed Browse frame and viewer masks stay distinct", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1000 });
  await page.goto(`/view/${SETTINGS}/`);
  const iframe = page.locator(canvasFrame("desktop"));
  const frame = iframe.contentFrame();
  const notifications = frame.getByRole("checkbox", {
    name: "Show notifications",
  });
  await expect(notifications).toBeChecked();
  await expectFrameTakesInput(iframe);
  await notifications.uncheck();
  await expect(frame.getByText("Workspace notifications are on.")).toBeHidden();
  await notifications.check();
  await expect(
    frame.getByText("Workspace notifications are on."),
  ).toBeVisible();
  const summary = frame.getByText("Notification schedule", { exact: true });
  const schedule = frame.getByText("Notifications arrive on workdays.");
  await summary.click();
  await expect(schedule).toBeVisible();
  await summary.click();
  await expect(schedule).toBeHidden();
  await expect(frame.locator(unexpectedDocumentScripts())).toHaveCount(0);
  expect((await iframe.getAttribute("sandbox"))?.split(/\s+/u)).not.toContain(
    "allow-scripts",
  );

  await page.goto(`/view/${WELCOME}/`);
  await setFrames(page, {
    desktop: true,
    mobile: true,
    light: true,
    dark: true,
  });
  await openPanelTab(page, "Browse");
  const highlight = page.getByRole("switch", { name: "Highlight components" });
  await highlight.click();
  await expect(page.locator(".mbk-highlight-mask:visible")).toHaveCount(4);
  const ids = await page
    .locator(".mbk-highlight-mask mask")
    .evaluateAll((nodes) => nodes.map((node) => node.id));
  expect(ids).toHaveLength(4);
  expect(new Set(ids).size).toBe(ids.length);
  await highlight.click();
  await expect(page.locator(".mbk-highlight-mask:visible")).toHaveCount(0);
  await expect(frame.locator(unexpectedDocumentScripts())).toHaveCount(0);
});
