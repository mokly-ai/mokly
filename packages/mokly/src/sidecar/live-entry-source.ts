import path from "node:path";

import type { Generation } from "./bundle.js";
import { storybookPeer } from "./storybook-folders.js";

export function splitHandle(handle: string): [file: string, name: string] {
  const separator = handle.lastIndexOf("#");
  return [handle.slice(0, separator), handle.slice(separator + 1)];
}

export interface StoryFile {
  hasMeta: boolean;
  preview: string | undefined;
  peer: string;
  stories: { name: string; dataKeys: readonly string[] }[];
}

export function liveStoryFiles(generation: Generation) {
  const files = new Map<string, StoryFile>();
  for (const { id } of generation.definitions?.stories ?? []) {
    const story = generation.stories.get(id);
    if (!story) continue;
    const { componentHandle, folder } = story;
    const [file, name] = splitHandle(id);
    let entry = files.get(componentHandle);
    if (!entry) {
      const preview =
        folder === undefined
          ? undefined
          : generation.compiled.storybookPreviews?.[folder]?.selected?.file;
      entry = {
        hasMeta: Object.hasOwn(
          generation.exports?.stories[file] ?? {},
          "default",
        ),
        preview,
        peer: storybookPeer(generation, folder),
        stories: [],
      };
      files.set(componentHandle, entry);
    }
    entry.stories.push({ name, dataKeys: story.dataKeys });
  }
  return files;
}

export function liveEntrySource(
  stories: ReadonlyMap<string, StoryFile>,
  root: string,
  handle: string,
  client: string,
  renderer?: string,
): string {
  const [file, name] = splitHandle(handle);
  const source = JSON.stringify(path.resolve(root, file));
  const runtime = JSON.stringify(client);
  const renderImport = renderer
    ? `import renderer from ${JSON.stringify(path.resolve(root, renderer))};`
    : "";
  const renderArg = renderer ? ", renderer" : "";
  const story = stories.get(handle);
  if (!story)
    return [
      `import { ${JSON.stringify(name)} as definition } from ${source};`,
      `import { startView } from ${runtime};`,
      renderImport,
      `export const start = startView(definition${renderArg});`,
    ].join("\n");
  const preview = story.preview
    ? `import * as preview from ${JSON.stringify(path.resolve(root, story.preview))};`
    : "const preview = undefined;";
  const bindings = story.stories.map(
    ({ name }, index) => `${JSON.stringify(name)} as story${index}`,
  );
  if (story.hasMeta) bindings.push("default as meta");
  const included = story.stories.map(
    (story, index) => `{...${JSON.stringify(story)}, input: story${index}}`,
  );
  return [
    `import {${bindings.join(", ")}} from ${source};`,
    preview,
    'import { composeStory, setProjectAnnotations, INTERNAL_DEFAULT_PROJECT_ANNOTATIONS as defaults } from "@storybook/react";',
    'import { combineParameters } from "storybook/preview-api";',
    'import { isStory, isPreview, getCoreAnnotations } from "storybook/internal/csf";',
    `import { startStories } from ${runtime};`,
    `export const start = startStories([${included.join(", ")}], ${story.hasMeta ? "meta" : "undefined"}, preview,
      { composeStory, setProjectAnnotations, defaults, combineParameters, isStory, isPreview, getCoreAnnotations });`,
  ].join("\n");
}
