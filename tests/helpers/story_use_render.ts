import type { TestContext } from "node:test";

import type { BundleResult } from "../../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { InstanceEdit } from "../../packages/mokly/src/generated/sidecar/InstanceEdit.js";
import type { PageResult } from "../../packages/mokly/src/generated/sidecar/PageResult.js";
import type { RenderResult } from "../../packages/mokly/src/generated/sidecar/RenderResult.js";
import { viteFixture } from "../fixtures/vite/support.js";

import { firstPart, installBindings, startSidecar } from "./sidecar.js";
import { write } from "./static_changes.js";

export async function storyUseFixture(
  context: TestContext,
  files: Record<string, string>,
  screenFile = "screen.mockup.tsx",
) {
  const { root, params } = await viteFixture(context);
  await Promise.all(
    Object.entries(files).map(([file, source]) => write(root, file, source)),
  );
  const storyFiles = Object.keys(files).filter((file) =>
    file.endsWith(".stories.tsx"),
  );
  const entryFiles = Object.keys(files).filter((file) =>
    file.endsWith(".mockup.tsx"),
  );
  const handle = `${screenFile}#default`;
  const start = async () => {
    const sidecar = startSidecar(context, root, {
      ...process.env,
      NODE_ENV: undefined,
    });
    await sidecar.call("hello");
    return sidecar;
  };
  const render = async (
    sidecar: Awaited<ReturnType<typeof start>>,
    generation: string,
  ) => {
    await sidecar.call("cssModules", { generation, classMaps: {} });
    const bindings = await installBindings(sidecar, generation);
    const axes = { generation, viewport: "mobile", colorScheme: "light" };
    return {
      title: (handle: string) => bindings[handle]?.title,
      screen: (
        props: Record<string, unknown> = {},
        instanceEdits?: Record<string, InstanceEdit>,
      ) =>
        sidecar.call<RenderResult>("renderScreen", {
          ...axes,
          handle,
          entry: bindings[handle],
          props,
          ...(instanceEdits ? { instanceEdits } : {}),
        }),
      component: (handle: string, props: Record<string, unknown> = {}) =>
        sidecar.call<RenderResult>("renderComponent", {
          ...axes,
          handle,
          entry: bindings[handle],
          props,
          slots: {},
          ignoreScope: "enabled",
        }),
      page: (handle: string) =>
        sidecar.call<PageResult>("renderPage", { generation, handle }),
      story: (storyId: string, props: Record<string, unknown> = {}) =>
        sidecar.call("renderStory", { ...axes, storyId, props }),
    };
  };
  return {
    root,
    async compile(
      vite: boolean,
      stories: boolean | string[] = true,
      renderer?: string,
    ) {
      const sidecar = await start();
      const files = {
        entryFiles,
        storiesFiles: Array.isArray(stories)
          ? stories
          : stories
            ? storyFiles
            : [],
      };
      const settings = {
        ...params,
        vite,
        parts: [
          {
            storybook: ".storybook",
            ...(renderer === undefined ? {} : { renderer }),
          },
        ],
        ...files,
        fileParts: firstPart(files),
      };
      const bundle = await sidecar.call<BundleResult>("bundle", settings);
      const { generation } = bundle;
      return {
        ...(await render(sidecar, generation)),
        /** Compile again with these changed files in the same sidecar. */
        async edited(changes: Record<string, string>) {
          for (const [file, source] of Object.entries(changes))
            await write(root, file, source);
          const next = await sidecar.call<BundleResult>("bundle", settings);
          return render(sidecar, next.generation);
        },
        async restore() {
          const restored = await start();
          await restored.call("restoreGeneration", {
            ...bundle,
            params: settings,
          });
          return render(restored, generation);
        },
      };
    },
  };
}

export function storyMetas(from: string, names: readonly string[]) {
  return Object.fromEntries(
    names.map((name) => [
      `${name}.stories.tsx`,
      `import { ${name} } from "${from}";
       export default { title: "${name}", component: ${name} };
       export const Primary = { render: () => <${name} /> };`,
    ]),
  );
}

export function withoutUsageMarkers(html: string) {
  return html.replace(
    /<!--mokly-(?:instance|slot):(?:start|end) [\s\S]*?-->/gu,
    "",
  );
}
