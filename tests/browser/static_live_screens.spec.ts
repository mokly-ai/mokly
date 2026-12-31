import fs from "node:fs/promises";

import { expect } from "@playwright/test";

import { currentDocumentPath } from "@mokly/model";

import { writeBrowserFile } from "../../packages/viewer/tests/browser_documents.js";

import { test } from "./browser_test.js";
import { liveCatalogue } from "./static_live_fixture.js";

const screens = {
  counter: "demo/counter/index.desktop.dark.html",
  panel: "demo/panel/saved/index.desktop.dark.html",
  fallback: "demo/failed/index.desktop.dark.html",
};

async function writeScreens(root: string) {
  await writeBrowserFile(
    root,
    "mokly.config.json",
    JSON.stringify({
      roots: [{ dir: "specs" }],
      colorSchemes: ["light", "dark"],
    }),
  );
  await writeBrowserFile(
    root,
    "specs/demo/counter.mockup.tsx",
    `import React, { useState } from "react";
    import { defineScreen, MockLink } from "@mokly/mokly";
    export default defineScreen({
      path: "demo/counter",
      title: "Counter",
      description: "",
      render() {
        const [count, setCount] = useState(0);
        const [submitted, setSubmitted] = useState(false);
        return <main>
          <button onClick={() => setCount(count + 1)}>Count: {count}</button>
          {count > 0 && <MockLink to="./panel/saved">Show saved panel</MockLink>}
          <form method="post" action="/live-form-target" onSubmit={() => setSubmitted(true)}>
            <button>Send</button>
          </form>
          {submitted && <p>Submit event fired</p>}
        </main>;
      },
    });`,
  );
  await writeBrowserFile(
    root,
    "specs/demo/panel.mockup.tsx",
    `import React, { useState } from "react";
    import { defineComponent } from "@mokly/mokly";
    export default defineComponent({
      path: "demo/panel",
      title: "Panel",
      description: "",
      propSchema: {
        type: "object", additionalProperties: false,
        properties: { label: { type: "string" } }, required: ["label"],
      },
      props: { label: "Default" },
      slots: ["children"],
      variants: [{ slug: "saved", title: "Saved", props: { label: "Saved" },
        slots: { children: <strong>Saved slot</strong> } }],
      render({ label, children }) {
        const [open, setOpen] = useState(false);
        return <main>
          <button onClick={() => setOpen(!open)}>{label} panel</button>
          {open && children}
        </main>;
      },
    });`,
  );
  await writeBrowserFile(
    root,
    "specs/demo/failed.mockup.tsx",
    `import React from "react";
    import { defineScreen } from "@mokly/mokly";
    export default defineScreen({
      path: "demo/failed",
      title: "Failed",
      description: "",
      render() {
        if (typeof window !== "undefined") throw new Error("Browser-only failure");
        return <h1>Static fallback</h1>;
      },
    });`,
  );
}

test("a plain static host starts a screen and saved slots and keeps a failed view static", async ({
  page,
  allowBrowserError,
}, info) => {
  const root = info.outputPath("catalogue");
  const hostRoot = info.outputPath("host");
  await fs.mkdir(root, { recursive: true });
  await writeScreens(root);
  const host = await liveCatalogue(root, hostRoot, screens);
  try {
    allowBrowserError({
      kind: "console",
      message: /\/live-form-target.*form-action 'none'/s,
    });
    await page.goto(host.url);
    const counter = page.frameLocator('iframe[title="counter"]');
    const panel = page.frameLocator('iframe[title="panel"]');
    const fallback = page.frameLocator('iframe[title="fallback"]');
    await expect(
      counter.getByRole("button", { name: "Count: 0" }),
    ).toBeVisible();
    await expect(
      panel.getByRole("button", { name: "Saved panel" }),
    ).toBeVisible();
    await expect(
      fallback.getByRole("heading", { name: "Static fallback" }),
    ).toBeVisible();
    const liveDirectory = `/${currentDocumentPath("mokly.live/")}`;
    expect(
      host.requests.filter((url) => url.startsWith(liveDirectory)),
    ).toEqual([]);

    await page.getByRole("button", { name: "Start counter" }).click();
    await expect(
      page.getByRole("status", { name: "counter status" }),
    ).toHaveText("ready");
    await counter.getByRole("button", { name: "Count: 0" }).click();
    await expect(
      counter.getByRole("button", { name: "Count: 1" }),
    ).toBeVisible();
    await expect(
      counter.getByRole("link", { name: "Show saved panel" }),
    ).toHaveAttribute("href", "../panel/saved/index.desktop.dark.html");
    await counter.getByRole("button", { name: "Send" }).click();
    await expect(counter.getByText("Submit event fired")).toBeVisible();
    expect(host.requests).not.toContain("/live-form-target");

    await page.getByRole("button", { name: "Start panel" }).click();
    await expect(page.getByRole("status", { name: "panel status" })).toHaveText(
      "ready",
    );
    await panel.getByRole("button", { name: "Saved panel" }).click();
    await expect(panel.getByText("Saved slot")).toBeVisible();

    await page.getByRole("button", { name: "Start fallback" }).click();
    await expect(
      page.getByRole("status", { name: "fallback status" }),
    ).toHaveText("failed");
    await expect(
      fallback.getByRole("heading", { name: "Static fallback" }),
    ).toBeVisible();
  } finally {
    await host.close();
  }
});
