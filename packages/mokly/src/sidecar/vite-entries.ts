import type { BundleParams } from "../generated/sidecar/BundleParams.js";

import { entryModule } from "./bundle-entry.js";
import { graphRenderers } from "./part-renderers.js";
import { probePreviews, storybookFolders } from "./storybook-folders.js";
import type { PreviewProbe } from "./storybook-folders.js";
import { fileSetup, graphSetups } from "./vite-setups.js";
import type { ViteGraphSetup } from "./vite-setups.js";

/** The preview selection of one Storybook folder, or none for an app setup. */
function folderProbe(
  folder: string | undefined,
  probe: PreviewProbe,
): PreviewProbe {
  if (folder === undefined)
    return { selections: {}, otherFiles: new Map(), links: {} };
  const selection = probe.selections[folder];
  return {
    selections: selection ? { [folder]: selection } : {},
    otherFiles: new Map(
      [...probe.otherFiles].filter(
        ([file]) =>
          file.slice(0, file.lastIndexOf("/") + 1) ===
          (folder ? `${folder}/` : ""),
      ),
    ),
    links: {},
  };
}

/**
 * Split the virtual entry by setup, with one preview in each Storybook graph.
 * `setups` gives the setup of each part, and each file compiles in the graph
 * of the setup of its part. The graphs take the configuration order of the
 * first part that uses their setup. One graph imports the renderer of each
 * part. Among several graphs, each graph defers the renderer of each part
 * whose files compile in it, also when the graph renders only stories of the
 * part, and of each part without files whose setup it has.
 */
export async function viteEntries(
  params: BundleParams,
  setups: readonly ViteGraphSetup[],
) {
  const distinct = graphSetups(setups);
  const multi = distinct.length > 1;
  const probe = await probePreviews(params, undefined, [
    ...new Set([
      ...storybookFolders(params),
      ...distinct.flatMap(({ storybook }) => storybook ?? []),
    ]),
  ]);
  const graphs = [];
  for (const setup of distinct) {
    const owns = (file: string) =>
      !multi || fileSetup(params, setups, file).key === setup.key;
    const entryFiles = params.entryFiles.filter(owns);
    const storiesFiles = params.storiesFiles.filter(owns);
    const roots = [...entryFiles, ...storiesFiles];
    const entry = await entryModule(
      { ...params, entryFiles, storiesFiles },
      multi ? folderProbe(setup.storybook, probe) : probe,
      multi
        ? graphRenderers(
            params,
            roots,
            (part) => setups[part]?.key === setup.key,
          )
        : undefined,
    );
    graphs.push({ setup, entry, roots });
  }
  return { graphs, probe };
}
