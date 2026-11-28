import fs from "node:fs/promises";
import path from "node:path";

import { ownBrowserCleanup } from "../../packages/viewer/tests/browser_cleanup.js";
import { buildStaticCatalogue } from "../helpers/build_site.js";
import { repositoryRoot } from "../helpers/fixture.js";
import { serveStaticFiles } from "../helpers/static_server.js";

/** The address of the published Storybook that the root gives. */
export const STORYBOOK_URL = "https://storybook.example.com/storybook";

/**
 * A built catalogue of one stories file, Menu, served as static files. Its
 * root gives the address of the published Storybook, and its meta title
 * gives the Storybook ids. Its first story, Collapsed, renders the Menu's own
 * page, and Expanded is its variant.
 */
export async function storybookLinksFixture() {
  const root = await fs.mkdtemp(
    path.join(
      process.env["MOKLY_VERIFICATION_RESOURCE_ROOT"] ??
        path.join(repositoryRoot, ".context"),
      "storybook-links-",
    ),
  );
  const hosts: Awaited<ReturnType<typeof serveStaticFiles>>[] = [];
  ownBrowserCleanup(async () => {
    for (const host of hosts) await host.close();
    await fs.rm(root, { recursive: true, force: true });
  });
  const source = path.join(root, "source");
  await fs.mkdir(path.join(source, "specs"), { recursive: true });
  await fs.mkdir(path.join(source, ".storybook"), { recursive: true });
  await fs.writeFile(
    path.join(source, "mokly.config.json"),
    JSON.stringify({
      repoRoot: ".",
      roots: [
        {
          dir: "specs",
          storybook: { config: ".storybook", url: STORYBOOK_URL },
        },
      ],
    }),
  );
  await fs.writeFile(
    path.join(source, ".storybook/main.ts"),
    'export default { stories: ["../specs"] };\n',
  );
  await fs.writeFile(
    path.join(source, "specs/menu.stories.tsx"),
    `export default {
  title: "Example/Menu",
  render: () => <button type="button">Options</button>,
};

export const Collapsed = {};
export const Expanded = {};
`,
  );
  await fs.symlink(
    path.join(repositoryRoot, "node_modules"),
    path.join(source, "node_modules"),
    "junction",
  );
  const output = path.join(source, "site");
  await buildStaticCatalogue(source, output);
  const copied = path.join(root, "site");
  await fs.cp(output, copied, { recursive: true });
  await fs.rm(source, { recursive: true });
  const host = await serveStaticFiles(copied);
  hosts.push(host);
  return host;
}
