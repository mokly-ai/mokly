import { createRequire } from "node:module";

import type * as Storybook from "@storybook/react";
import type * as Csf from "storybook/internal/csf";
import type * as Preview from "storybook/preview-api";

import type { BundleExports } from "./bundle-exports.js";
import type { Generation } from "./bundle.js";
import type { ExportNameCache } from "./export-name-cache.js";
import { orderedExports } from "./export-order.js";
import {
  composePortableStory,
  enumerableStoryMeta,
  record,
  storyPreview,
} from "./story-composition.js";
import type { PortableStory, RenderComposition } from "./story-composition.js";
import { previewSetupHooks } from "./story-hooks.js";
import { storybookTitle } from "./story-ids.js";
import { storybookFolder, storybookPeer } from "./storybook-folders.js";
import { withStorybookIo } from "./storybook-load.js";

type StoryInput = Parameters<typeof Storybook.composeStory>[0];

export interface StoredStory {
  id: string;
  name: string;
  componentHandle: string;
  /** The Storybook folder of the story's part, whose preview setup it runs. */
  folder: string | undefined;
  compose: (
    cleanups: Csf.CleanupCallback[],
    captureContext: RenderComposition["captureContext"],
  ) => PortableStory;
  beforeAll: readonly Csf.BeforeAll[];
  dataKeys: readonly string[];
}

interface ReadStory {
  exportName: string;
  title: string;
  tags: string[];
  story: PortableStory;
  compose: StoredStory["compose"];
}

interface ReadStories {
  component: unknown;
  folder: string | undefined;
  title: string;
  description: string;
  beforeAll: StoredStory["beforeAll"];
  stories: ReadStory[];
}

export function readStories(
  generation: Generation,
  file: string,
  module: Record<string, unknown>,
  previews: BundleExports["previews"],
  cache: ExportNameCache,
): ReadStories {
  const folder = storybookFolder(generation.params, file);
  const peer = storybookPeer(generation, folder);
  const require = createRequire(peer);
  const { storybook, csf, preview } = withStorybookIo(() => ({
    storybook: require(peer) as typeof Storybook,
    csf: require("storybook/internal/csf") as typeof Csf,
    preview: require("storybook/preview-api") as typeof Preview,
  }));
  const factory = Object.values(module).find(csf.isStory);
  const rawMeta = record(module.default ?? factory?.meta.input);
  const meta = enumerableStoryMeta(rawMeta);
  const { value: previewConfig, annotations } = storyPreview(
    csf,
    factory?.meta.preview,
    folder !== undefined && previews && Object.hasOwn(previews, folder)
      ? previews[folder]
      : undefined,
  );
  const title = entryTitle(rawMeta, file, factory !== undefined);
  const setProject = () =>
    storybook.setProjectAnnotations([{ tags: ["mokly"] }, annotations]);
  const project = setProject();
  const selected: [string, unknown][] = [];
  for (const [name, value] of orderedExports(
    generation.sources.get(file) ?? "",
    module,
    file,
    cache,
  )) {
    if (
      name === "default" ||
      name === "__namedExportsOrder" ||
      !csf.isExportStory(name, meta)
    )
      continue;
    const factoryStory = csf.isStory(value);
    if (factory && !factoryStory) continue;
    const authored = factoryStory ? value.input : value;
    const tags = csf.combineTags(
      "dev",
      "test",
      ...(project.tags ?? []),
      ...(meta.tags ?? []),
      ...((authored as StoryInput | undefined)?.tags ?? []),
    );
    if (tags.includes("dev") && tags.includes("mokly"))
      selected.push([name, authored]);
  }

  const api = {
    composeStory: storybook.composeStory,
    combineParameters: preview.combineParameters,
  };
  const stories = selected.map(([exportName, authored]): ReadStory => {
    const input = record(authored);
    const story = composePortableStory(
      api,
      exportName,
      authored,
      meta,
      project,
    );
    return {
      exportName,
      title:
        (typeof authored !== "function" && typeof input.name === "string"
          ? input.name
          : undefined) ??
        (typeof input.storyName === "string" ? input.storyName : undefined) ??
        csf.storyNameFromExport(exportName),
      tags: customTags(story.tags),
      story,
      compose: (cleanups, captureContext) =>
        composePortableStory(api, exportName, authored, meta, setProject(), {
          cleanups,
          captureContext,
        }),
    };
  });
  const docs = record(stories[0]?.story.parameters.docs);
  const description = record(docs.description).component;
  return {
    component: rawMeta.component,
    folder,
    title,
    description: typeof description === "string" ? description : "",
    beforeAll: previewSetupHooks(
      csf,
      storybook.INTERNAL_DEFAULT_PROJECT_ANNOTATIONS,
      previewConfig,
      annotations,
    ),
    stories,
  };
}

const builtInTags = new Set([
  "dev",
  "test",
  "mokly",
  "autodocs",
  "play-fn",
  "test-fn",
  "manifest",
  "attached-mdx",
  "unattached-mdx",
]);

function customTags(tags: readonly string[]): string[] {
  return tags.filter(
    (tag) => !builtInTags.has(tag) && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(tag),
  );
}

function entryTitle(
  meta: Record<string, unknown>,
  file: string,
  factory: boolean,
): string {
  const component = record(meta.component);
  return (
    storybookTitle(meta, factory)?.split("/").at(-1) ??
    (typeof component.displayName === "string"
      ? component.displayName
      : undefined) ??
    (typeof component.name === "string" ? component.name : undefined) ??
    file.split("/").at(-1)!.split(".")[0]!
  );
}
