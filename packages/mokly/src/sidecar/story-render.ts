import type { ReactRenderer } from "@storybook/react";
import type { ReactNode } from "react";
import type {
  CleanupCallback,
  LegacyStoryFn,
  StoryContext,
} from "storybook/internal/csf";

import { AuthoringError } from "../authoring/errors.js";
import type { RenderSession } from "../authoring/runtime.js";
import type { RenderResult } from "../generated/sidecar/RenderResult.js";
import type { RenderStoryParams } from "../generated/sidecar/RenderStoryParams.js";
import type { RenderStoryResult } from "../generated/sidecar/RenderStoryResult.js";

import type { Generation } from "./bundle.js";
import { SidecarError } from "./errors.js";
import { renderMarkup } from "./render-markup.js";
import {
  copyRecords,
  renderSession,
  withRenderSession,
} from "./render-session.js";
import type { RenderScope } from "./render-session.js";
import { countLateLoaders } from "./story-loaders.js";
import { readStoryParameters } from "./story-parameters.js";
import type { StoredStory } from "./story-reader.js";
import { storyReason } from "./story-reason.js";
import { drainCleanups, setupStories } from "./story-setup.js";

type PreparedContext = StoryContext<ReactRenderer> & {
  unboundStoryFn?: LegacyStoryFn<ReactRenderer>;
};

class StoryWorkError extends Error {
  constructor(cause: unknown) {
    super("Story work failed", { cause });
  }
}

export function renderStory(
  generation: Generation,
  params: RenderStoryParams,
): Promise<RenderStoryResult> {
  return withRenderSession(
    generation,
    params.storyId,
    params,
    async (session, scope) => {
      const stored = generation.stories.get(params.storyId)!;
      const { id: storyId, name } = stored;
      session.storyComponentHandle = stored.componentHandle;
      try {
        return await renderStoredStory(
          generation,
          stored,
          params,
          session,
          scope,
        );
      } catch (error) {
        if (!(error instanceof StoryWorkError)) throw error;
        const cause: unknown = error.cause;
        if (isFatalRenderError(cause)) throw cause;
        return { storyId, name, reason: storyReason(generation, cause) };
      }
    },
  );
}

function isFatalRenderError(
  error: unknown,
): error is SidecarError | AuthoringError {
  try {
    return error instanceof SidecarError || error instanceof AuthoringError;
  } catch {
    return false;
  }
}

async function renderStoredStory(
  generation: Generation,
  stored: StoredStory,
  params: RenderStoryParams,
  session: RenderSession,
  scope: RenderScope,
): Promise<RenderResult> {
  const cleanups: CleanupCallback[] = [];
  let result: RenderResult;
  try {
    await startFromSetup(generation, stored, session, scope);
    const Story = await prepareStory(generation, stored, params, cleanups);
    result = renderMarkup(
      generation,
      session,
      scope,
      scope.runtime.react.createElement(Story),
      {
        render(renderToStaticMarkup, node) {
          try {
            return scope.runtime.render(session, () =>
              renderToStaticMarkup(node),
            );
          } catch (error) {
            throw new StoryWorkError(error);
          }
        },
      },
    );
  } catch (error) {
    await drainCleanups(cleanups);
    throw error;
  }
  const failure = await drainCleanups(cleanups);
  if (failure) throw new StoryWorkError(failure.error);
  return result;
}

/**
 * Set up the folder of a story, and start the story from the records of the
 * setup. The hooks run in a session of their own, so no story depends on the
 * view that ran them.
 */
async function startFromSetup(
  generation: Generation,
  stored: StoredStory,
  session: RenderSession,
  scope: RenderScope,
): Promise<void> {
  const setup = renderSession(
    generation,
    { viewport: "desktop", colorScheme: "light" },
    session.location,
    scope,
  );
  try {
    const records = await scope.runtime.withSession(setup, () =>
      setupStories(generation, stored.folder, stored.beforeAll, setup),
    );
    Object.assign(session, copyRecords(records));
  } catch (error) {
    throw new StoryWorkError(error);
  }
}

async function prepareStory(
  generation: Generation,
  stored: StoredStory,
  params: RenderStoryParams,
  cleanups: CleanupCallback[],
): Promise<() => ReactNode> {
  const props = structuredClone(params.props);
  const loaders: Promise<unknown>[] = [];
  try {
    let prepared: PreparedContext | undefined;
    const story = stored.compose(
      cleanups,
      (context) => {
        prepared = context;
      },
      loaders,
    );
    for (const key of stored.dataKeys) {
      if (!Object.hasOwn(props, key)) delete story.args[key];
    }
    Object.defineProperties(
      story.args,
      Object.getOwnPropertyDescriptors(props),
    );
    const { viewports, colorSchemes } = readStoryParameters(
      story.parameters.mokly,
    );
    Object.defineProperties(
      story.globals,
      Object.getOwnPropertyDescriptors({
        ...viewports.get(params.viewport),
        ...colorSchemes.get(params.colorScheme),
        moklyViewport: params.viewport,
        moklyColorScheme: params.colorScheme,
      }),
    );
    await story.load();
    const context = prepared;
    const unboundStoryFn = context?.unboundStoryFn;
    // A Storybook without the prepared render function keeps the portable call.
    return () =>
      context && typeof unboundStoryFn === "function"
        ? unboundStoryFn(context)
        : story();
  } catch (error) {
    countLateLoaders(loaders);
    throw new StoryWorkError(error);
  }
}
