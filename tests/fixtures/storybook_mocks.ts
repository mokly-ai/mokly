import path from "node:path";

import { folder } from "./storybook_vite.js";

export const preview = `${folder}/preview.ts`;
export const realModule = "packages/ui/session.ts";
export const manualModule = "packages/ui/__mocks__/session.ts";
export const realSession = `export const session = () => "real session";`;
export const mockSession = `export const session = () => "mock session";`;

export function mockPreview(...calls: string[]) {
  return `import { sb } from 'storybook/test';
    ${calls.join("\n")}
    export default {};`;
}

export function dependencyFiles(
  name: string,
  manifest: object,
  modules: Record<string, string>,
) {
  const directory = `packages/ui/node_modules/${name}`;
  return Object.fromEntries(
    Object.entries({
      "package.json": JSON.stringify({ name, ...manifest }),
      ...modules,
    }).map(([file, source]) => [path.posix.join(directory, file), source]),
  );
}
