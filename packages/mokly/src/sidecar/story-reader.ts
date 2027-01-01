import { createRequire } from "node:module";

import type * as Storybook from "@storybook/react";
import type * as Csf from "storybook/internal/csf";
import type * as Preview from "storybook/preview-api";

import type { BundleExports } from "./bundle-exports.js";
import type { Generation } from "./bundle.js";
import type { ExportNameCache } from "./export-name-cache.js";
import { orderedExports } from "./export-order.js";
import { storybookTitle } from "./story-ids.js";
import { followLoaders } from "./story-loaders.js";
import { composeMoklyParameter } from "./story-parameter-merge.js";
import { previewSetupHooks } from "./story-setup.js";
import { storybookFolder, storybookPeer } from "./storybook-folders.js";
import { withStorybookIo } from "./storybook-load.js";

export type PortableStory = ReturnType<typeof Storybook.composeStory>;

type ProjectAnnotations = ReturnType<typeof Storybook.setProjectAnnotations>;
type StoryInput = Parameters<typeof Storybook.composeStory>[0];
type StoryMeta = Parameters<typeof Storybook.composeStory>[1];
type BeforeEach = NonNullable<ProjectAnnotations["beforeEach"]>;
type Loaders = NonNullable<ProjectAnnotations["loaders"]>;
type CaptureContext = (
  context: Csf.StoryContext<Storybook.ReactRenderer>,
) => void;

export interface StoredStory {
  id: string;
  name: string;
  componentHandle: string;
  /** The Storybook folder of the story's part, whose preview setup it runs. */
  folder: string | undefined;
  compose: (
    cleanups: Csf.CleanupCallback[],
    captureContext: CaptureContext,
  ) => PortableStory;
  beforeAll: readonly Csf.BeforeAll[];
  dataKeys: readonly string[];
}

interface RenderComposition {
  cleanups: Csf.CleanupCallback[];
  captureContext: CaptureContext;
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
  const factoryPreview = factory?.meta.preview;
  const previewModule = record(
    folder !== undefined && previews && Object.hasOwn(previews, folder)
      ? previews[folder]
      : undefined,
  );
  const previewConfig = factoryPreview ?? previewModule?.default;
  const annotations = csf.isPreview(previewConfig)
    ? previewConfig.composed
    : record(factoryPreview ?? previewModule);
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

  const compose = (
    exportName: string,
    authored: unknown,
    project: ProjectAnnotations,
    render?: RenderComposition,
  ) => {
    const { beforeEach, loaders } = project;
    const wrap = (value: unknown) =>
      render ? wrapStoryHooks(value, render.cleanups) : value;
    try {
      if (render) {
        // The combined project hooks include core and addon hooks.
        if (beforeEach)
          project.beforeEach = wrapBeforeEach(beforeEach, render.cleanups);
        const followed = followLoaders(loaders ?? []);
        project.loaders = [render.captureContext, ...followed];
      }
      const story = wrap(authored) as StoryInput;
      const composedMeta = wrap({ ...meta }) as StoryMeta;
      return composeMoklyParameter(
        preview.combineParameters,
        [project, composedMeta],
        story,
        () =>
          storybook.composeStory(story, composedMeta, undefined, exportName),
      );
    } finally {
      if (render) Object.assign(project, { beforeEach, loaders });
    }
  };
  const stories = selected.map(([exportName, authored]): ReadStory => {
    const input = record(authored);
    const story = compose(exportName, authored, project);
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
        compose(exportName, authored, setProject(), {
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

function enumerableStoryMeta(meta: Record<string, unknown>): StoryMeta {
  const view: StoryMeta = Object.create(null);
  for (const key of Reflect.ownKeys(meta)) {
    if (Object.getOwnPropertyDescriptor(meta, key)?.enumerable) {
      Object.defineProperty(view, key, {
        enumerable: true,
        get: () => Reflect.get(meta, key),
      });
    }
  }
  return view;
}

interface HookAnnotations {
  beforeEach?: BeforeEach;
  loaders?: Loaders;
  story?: Pick<HookAnnotations, "beforeEach" | "loaders">;
}

function wrapStoryHooks(
  value: unknown,
  cleanups: Csf.CleanupCallback[],
): unknown {
  if (!isRecord(value)) return value;
  const annotations = value as HookAnnotations;
  const wrap = ({ beforeEach, loaders }: HookAnnotations) => ({
    ...(beforeEach && { beforeEach: wrapBeforeEach(beforeEach, cleanups) }),
    ...(loaders && { loaders: followLoaders(loaders) }),
  });
  const { story } = annotations;
  const nested = wrap(story ?? {});
  const overrides = {
    ...wrap(annotations),
    ...(Object.keys(nested).length && { story: { ...story, ...nested } }),
  };
  if (!Object.keys(overrides).length) return value;

  const descriptors = {
    ...Object.getOwnPropertyDescriptors(value),
    ...Object.getOwnPropertyDescriptors(overrides),
  };
  const prototype = Object.getPrototypeOf(value);
  if (typeof value !== "function") return Object.create(prototype, descriptors);

  // A CSF 2 story must stay callable and keep its arity for argType inference.
  const render = value;
  function copied(this: unknown, ...args: unknown[]): unknown {
    return Reflect.apply(render, this, args);
  }
  return Object.defineProperties(
    Object.setPrototypeOf(copied, prototype),
    descriptors,
  );
}

function wrapBeforeEach(
  beforeEach: BeforeEach,
  cleanups: Csf.CleanupCallback[],
): BeforeEach {
  const hooks = Array.isArray(beforeEach) ? beforeEach : [beforeEach];
  return hooks.map((hook) => async (context) => {
    const cleanup = await hook(context);
    if (cleanup) cleanups.push(cleanup);
  });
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

function record(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    value !== null && (typeof value === "object" || typeof value === "function")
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
