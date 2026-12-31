import { expect } from "@playwright/test";

import { writeBrowserFile } from "../../packages/viewer/tests/browser_documents.js";
import { liveStorybookFiles } from "../fixtures/static_live_storybook.js";

import { test } from "./browser_test.js";
import { liveCatalogue } from "./static_live_fixture.js";

test("a Vite Storybook export starts the first story and a saved story on one module", async ({
  page,
}, info) => {
  const root = info.outputPath("catalogue");
  for (const [file, text] of Object.entries(liveStorybookFiles)) {
    await writeBrowserFile(root, file, text);
  }
  const host = await liveCatalogue(
    root,
    info.outputPath("host"),
    {
      first: "card/index.desktop.dark.html",
      saved: "card/WithSavedLabel/index.desktop.dark.html",
    },
    1,
  );
  try {
    await page.goto(host.url);
    let parentModule: string | undefined;
    for (const [title, label, variant] of [
      ["first", "First primary dark", undefined],
      ["saved", "Saved variant dark", "WithSavedLabel"],
    ] as const) {
      const frame = page.frameLocator(`iframe[title="${title}"]`);
      const card = frame.getByRole("region", { name: "Story preview" });
      await expect(
        card.getByRole("button", { name: `${label}: 0` }),
      ).toBeVisible();
      const template = frame.locator("template[data-mokly-live-map]");
      await expect(template).toHaveCount(1);
      const map = await template.evaluate(
        (node) => (node as HTMLTemplateElement).content.textContent,
      );
      const { module, data }: { module: string; data: { variant?: string } } =
        JSON.parse(map ?? "");
      expect(data.variant).toBe(variant);
      parentModule ??= module;
      expect(module).toBe(parentModule);
      await page.getByRole("button", { name: `Start ${title}` }).click();
      await expect(
        page.getByRole("status", { name: `${title} status` }),
      ).toHaveText("ready");
      await card.getByRole("button", { name: `${label}: 0` }).click();
      await expect(
        card.getByRole("button", { name: `${label}: 1` }),
      ).toBeVisible();
    }
  } finally {
    await host.close();
  }
});
