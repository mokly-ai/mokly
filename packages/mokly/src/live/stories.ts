import type * as Csf from "storybook/internal/csf";

import {
  composePortableStory,
  enumerableStoryMeta,
  loadPortableStory,
  record,
  storyPreview,
} from "../sidecar/story-composition.js";
import type { StoryApi } from "../sidecar/story-composition.js";
import { drainCleanups, previewSetupHooks } from "../sidecar/story-hooks.js";

import { liveRenderData } from "./data.js";
import { renderLiveView } from "./start.js";
import type { LiveStart } from "./start.js";

interface IncludedStory {
  name: string;
  input: unknown;
  dataKeys: readonly string[];
}

export function startStories(
  stories: readonly IncludedStory[],
  meta: unknown,
  preview: unknown,
  api: StoryApi & Pick<typeof Csf, "isStory">,
) {
  return async ({ data, failed }: LiveStart): Promise<void> => {
    const input = await liveRenderData(data);
    const story =
      input.variant === undefined
        ? stories[0]
        : stories.find(({ name }) => name === input.variant);
    if (!story) throw new Error("unknown live story");
    const factory = api.isStory(story.input) ? story.input : undefined;
    const { value, annotations } = storyPreview(
      api,
      factory?.meta.preview,
      preview,
    );
    const cleanups: Csf.CleanupCallback[] = [];
    function stop(event: PageTransitionEvent) {
      if (!event.persisted) void cleanup({ wait: false });
    }
    function cleanup(options?: { wait: boolean }) {
      window.removeEventListener("pagehide", stop);
      return drainCleanups(cleanups, options);
    }
    try {
      for (const hook of previewSetupHooks(
        api,
        api.defaults,
        value,
        annotations,
      )) {
        const callback = await hook();
        if (callback) cleanups.push(callback);
      }
      const project = api.setProjectAnnotations([
        { tags: ["mokly"] },
        annotations,
      ]);
      const storyMeta = enumerableStoryMeta(
        record(meta ?? factory?.meta.input),
      );
      const View = await loadPortableStory(
        (captureContext) =>
          composePortableStory(
            api,
            story.name,
            factory ? factory.input : story.input,
            storyMeta,
            project,
            { cleanups, captureContext },
          ),
        story.dataKeys,
        input,
      );
      window.addEventListener("pagehide", stop);
      await renderLiveView(View, input, "component", undefined, () => {
        void cleanup();
        failed();
      });
    } catch (error) {
      await cleanup();
      throw error;
    }
  };
}
