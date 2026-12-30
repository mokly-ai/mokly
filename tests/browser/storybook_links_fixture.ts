import fs from "node:fs/promises";
import path from "node:path";

import { ownBrowserCleanup } from "../../packages/viewer/tests/browser_cleanup.js";
import { repositoryRoot } from "../helpers/fixture.js";
import { timeFixturePhase } from "../helpers/fixture_timing.js";
import {
  CommandDrainError,
  registeredCommand,
} from "../helpers/static_publication.js";
import { serveStaticFiles } from "../helpers/static_server.js";

/** The address of the published Storybook that the root gives. */
export const STORYBOOK_URL = "https://storybook.example.com/storybook";

/**
 * The names of a page whose title, story and variant are each one word that
 * is wider than the right panel.
 */
export const LONG_NAMES = {
  title: "Pneumonoultramicroscopicsilicovolcanoconiosis",
  story: "Supercalifragilisticexpialidocioussupercalifragilistic",
  variant: "Floccinaucinihilipilificationfloccinaucinihilipilification",
} as const;

type StaticHost = Awaited<ReturnType<typeof serveStaticFiles>>;

/**
 * A built catalogue of two stories files, served as static files. Its root
 * gives the address of the published Storybook, and the meta title of Menu
 * gives its Storybook ids. Its first story, Collapsed, renders the Menu's own
 * page, and Expanded is its variant. The page of the other file, long-names,
 * has the names of `LONG_NAMES`. Teardown aborts the setup, also one that a
 * hook timeout abandoned, and waits until the setup settles. The build settles
 * only after its processes drained, so teardown then closes the host and
 * removes the files. When the drain fails, teardown fails with its error and
 * keeps the files for diagnosis.
 */
export async function storybookLinksFixture(): Promise<StaticHost> {
  const root = await fs.mkdtemp(
    path.join(
      process.env["MOKLY_VERIFICATION_RESOURCE_ROOT"] ??
        path.join(repositoryRoot, ".context"),
      "storybook-links-",
    ),
  );
  const abort = new AbortController();
  const setup = serveBuiltCatalogue(root, abort.signal);
  ownBrowserCleanup(async () => {
    abort.abort();
    const host = await setup.catch((error: unknown) => {
      // A process of the build can still run, so the files stay.
      if (error instanceof CommandDrainError) throw error;
      return undefined;
    });
    await host?.close();
    await fs.rm(root, { recursive: true, force: true });
  });
  return setup;
}

/** Write the sources, build them, and serve a copy of the output alone. */
async function serveBuiltCatalogue(
  root: string,
  signal: AbortSignal,
): Promise<StaticHost> {
  const source = path.join(root, "source");
  await fs.mkdir(path.join(source, "specs"), { recursive: true });
  await fs.mkdir(path.join(source, ".storybook"), { recursive: true });
  await fs.writeFile(
    path.join(source, "mokly.config.json"),
    JSON.stringify({
      repoRoot: ".",
      roots: [{ dir: "specs" }],
      storybook: { config: ".storybook", url: STORYBOOK_URL },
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
  await fs.writeFile(
    path.join(source, "specs/long-names.stories.tsx"),
    `export default {
  title: "Example/${LONG_NAMES.title}",
  render: () => <button type="button">Options</button>,
};

export const First = { name: "${LONG_NAMES.story}" };
export const Second = { name: "${LONG_NAMES.variant}" };
export const Third = { name: "Short" };
`,
  );
  await fs.symlink(
    path.join(repositoryRoot, "node_modules"),
    path.join(source, "node_modules"),
    "junction",
  );
  const output = path.join(source, "site");
  await buildCatalogue(source, output, signal);
  const copied = path.join(root, "site");
  await fs.cp(output, copied, {
    recursive: true,
    // The copy takes no signal, so each copied file checks it.
    filter: () => {
      signal.throwIfAborted();
      return true;
    },
  });
  await fs.rm(source, { recursive: true });
  signal.throwIfAborted();
  return serveStaticFiles(copied);
}

/**
 * Build the sources with the shim in a process group that the verification
 * owner registers before the build runs. An abort kills the group. The build
 * settles only after the owner drained its processes, and a failed drain
 * rejects with `CommandDrainError`.
 */
async function buildCatalogue(
  source: string,
  output: string,
  signal: AbortSignal,
): Promise<void> {
  await timeFixturePhase(
    "browser-catalogue",
    "static-build",
    false,
    async () => {
      signal.throwIfAborted();
      const build = await registeredCommand(
        source,
        "build",
        ["--no-changes", "--out", output, "--sidecars", "1"],
        "plain",
        {},
      );
      const stop = () => build.signal("SIGKILL");
      // An abort during the registration finds no listener.
      if (signal.aborted) stop();
      else signal.addEventListener("abort", stop, { once: true });
      try {
        const result = await build.result;
        signal.throwIfAborted();
        if (result.code !== 0)
          throw new Error(
            `Fixture build failed: ${result.stderr}\n${result.stdout}`,
          );
      } finally {
        signal.removeEventListener("abort", stop);
      }
    },
  );
}
