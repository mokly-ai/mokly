import type * as Storybook from "@storybook/react";
import type * as Csf from "storybook/internal/csf";
import type * as Preview from "storybook/preview-api";

import { composeMoklyParameter } from "./story-parameter-merge.js";
import { readStoryParameters } from "./story-parameters.js";

export type PortableStory = ReturnType<typeof Storybook.composeStory>;
type ProjectAnnotations = ReturnType<typeof Storybook.setProjectAnnotations>;
type StoryInput = Parameters<typeof Storybook.composeStory>[0];
type StoryMeta = Parameters<typeof Storybook.composeStory>[1];
type BeforeEach = NonNullable<ProjectAnnotations["beforeEach"]>;
type StoryContext = Csf.StoryContext<Storybook.ReactRenderer>;
type PreparedContext = StoryContext & {
  unboundStoryFn?: Csf.LegacyStoryFn<Storybook.ReactRenderer>;
};

export interface StoryApi {
  composeStory: typeof Storybook.composeStory;
  setProjectAnnotations: typeof Storybook.setProjectAnnotations;
  defaults: typeof Storybook.INTERNAL_DEFAULT_PROJECT_ANNOTATIONS;
  combineParameters: typeof Preview.combineParameters;
  isPreview: typeof Csf.isPreview;
  getCoreAnnotations: typeof Csf.getCoreAnnotations;
}

export interface RenderComposition {
  cleanups: Csf.CleanupCallback[];
  captureContext(context: StoryContext): void;
}

export function storyPreview(
  api: Pick<StoryApi, "isPreview">,
  factory: unknown,
  preview: unknown,
) {
  const value = factory ?? record(preview).default;
  return {
    value,
    annotations: api.isPreview(value)
      ? value.composed
      : record(factory ?? preview),
  };
}

export function enumerableStoryMeta(meta: Record<string, unknown>): StoryMeta {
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

export function composePortableStory(
  api: Pick<StoryApi, "composeStory" | "combineParameters">,
  name: string,
  authored: unknown,
  meta: StoryMeta,
  project: ProjectAnnotations,
  render?: RenderComposition,
): PortableStory {
  const { beforeEach, loaders } = project;
  const wrap = (value: unknown) =>
    render ? wrapStoryHooks(value, render.cleanups) : value;
  try {
    if (render) {
      if (beforeEach)
        project.beforeEach = wrapBeforeEach(beforeEach, render.cleanups);
      project.loaders = [render.captureContext, ...(loaders ?? [])];
    }
    const story = wrap(authored) as StoryInput;
    const composedMeta = wrap({ ...meta }) as StoryMeta;
    return composeMoklyParameter(
      api.combineParameters,
      [project, composedMeta],
      story,
      () => api.composeStory(story, composedMeta, undefined, name),
    );
  } finally {
    if (render) Object.assign(project, { beforeEach, loaders });
  }
}

interface HookAnnotations {
  beforeEach?: BeforeEach;
  story?: Pick<HookAnnotations, "beforeEach">;
}

function wrapStoryHooks(
  value: unknown,
  cleanups: Csf.CleanupCallback[],
): unknown {
  if (!isRecord(value)) return value;
  const { beforeEach, story } = value as HookAnnotations;
  if (!beforeEach && !story?.beforeEach) return value;

  const overrides = {
    ...(beforeEach && { beforeEach: wrapBeforeEach(beforeEach, cleanups) }),
    ...(story?.beforeEach && {
      story: {
        ...story,
        beforeEach: wrapBeforeEach(story.beforeEach, cleanups),
      },
    }),
  };
  const descriptors = {
    ...Object.getOwnPropertyDescriptors(value),
    ...Object.getOwnPropertyDescriptors(overrides),
  };
  const prototype = Object.getPrototypeOf(value);
  if (typeof value !== "function") return Object.create(prototype, descriptors);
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

export async function loadPortableStory(
  compose: (capture: RenderComposition["captureContext"]) => PortableStory,
  dataKeys: readonly string[],
  {
    props,
    viewport,
    colorScheme,
  }: {
    props: Record<string, unknown>;
    viewport: string;
    colorScheme: string;
  },
) {
  let prepared: PreparedContext | undefined;
  const story = compose((context) => {
    prepared = context;
  });
  for (const key of dataKeys) {
    if (!Object.hasOwn(props, key)) delete story.args[key];
  }
  Object.defineProperties(
    story.args,
    Object.getOwnPropertyDescriptors(structuredClone(props)),
  );
  const { viewports, colorSchemes } = readStoryParameters(
    story.parameters.mokly,
  );
  Object.defineProperties(
    story.globals,
    Object.getOwnPropertyDescriptors({
      ...viewports.get(viewport),
      ...colorSchemes.get(colorScheme),
      moklyViewport: viewport,
      moklyColorScheme: colorScheme,
    }),
  );
  await story.load();
  const context = prepared;
  const render = context?.unboundStoryFn;
  return () =>
    context && typeof render === "function" ? render(context) : story();
}

export function record(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    value !== null && (typeof value === "object" || typeof value === "function")
  );
}
