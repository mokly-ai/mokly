import { readFileSync } from "node:fs";

import { expect } from "@playwright/test";

import { DESKTOP_ORIGIN } from "../origin.js";

import { withProfile } from "./profile-run";
import { expectShellSettings, profileDirectory, screenshot } from "./shell";

const packageJson = JSON.parse(
  readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
) as { devDependencies: { electron: string } };

/** Open the shell offline, with no API reachable. */
export default async function setup(): Promise<void> {
  await withProfile(profileDirectory("offline-profile"), async (run) => {
    const electron = await run.open();
    const versions = await electron.evaluate(() => process.versions);
    expect(versions.electron).toBe(packageJson.devDependencies.electron);
    expect(versions.chrome?.split(".")[0]).toBe("152");
    const page = await electron.firstWindow();
    await expect(
      page.getByRole("heading", { name: "Add a repository" }),
    ).toBeVisible();
    expect(page.url()).toBe(DESKTOP_ORIGIN + "/local");
    await screenshot(page, "offline-launch");
    await expectShellSettings(electron);
  });
}
