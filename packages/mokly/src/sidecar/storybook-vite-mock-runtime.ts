import path from "node:path";
import { fileURLToPath } from "node:url";

import { storybookResolve } from "./storybook-vite-presets.js";
import { viteExternal } from "./vite-external.js";
import { viteUrl } from "./vite-urls.js";

export const storybookMockRuntime = "\0mokly-storybook-mocker";

/** Bootstrap Storybook's bundled Vitest mocker in Node before any mock runs. */
export function storybookMockRuntimeSource(
  manifest: string,
  browser = false,
): string {
  const directory = path.dirname(fileURLToPath(manifest));
  const dependency = (name: string) =>
    JSON.stringify(
      browser
        ? name
        : viteUrl(
            viteExternal(fileURLToPath(storybookResolve(name, directory))),
          ),
    );
  const test = dependency("storybook/test");
  const runtime = dependency("storybook/internal/mocking-utils/mocker-runtime");
  return `import { spyOn } from ${test};
    if (globalThis.__vitest_mocker__ === undefined) {
      globalThis.__STORYBOOK_MODULE_TEST__ = { spyOn };
      await import(${runtime});
    }`;
}
