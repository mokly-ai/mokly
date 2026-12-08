import type { BundleParams } from "../generated/sidecar/BundleParams.js";

import { entryModule } from "./bundle-entry.js";
import { graphRenderers } from "./part-renderers.js";
import {
  probePreviews,
  storybookFolder,
  storybookFolders,
} from "./storybook-folders.js";
import type { PreviewProbe } from "./storybook-folders.js";

function folderProbe(folder: string, probe: PreviewProbe): PreviewProbe {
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
 * Split the virtual entry by discovered root, with one preview in each graph.
 * One graph imports the renderer of each part. Among several graphs, each
 * graph defers the renderer of each part whose files compile in it, also when
 * the graph renders only stories of the part. The renderer of a part without
 * files goes to the graph of its Storybook folder, or to the first graph when
 * that folder does not exist.
 */
export async function viteEntries(params: BundleParams, folders: string[]) {
  const multi = folders.length > 1;
  const probe = await probePreviews(params, undefined, [
    ...new Set([...storybookFolders(params), ...folders]),
  ]);
  const known = new Set(folders);
  const pick = (folder: string | undefined) =>
    folder !== undefined && known.has(folder) ? folder : folders[0];
  const graphs = [];
  for (const folder of folders.length ? folders : [undefined]) {
    const entryFiles = multi
      ? params.entryFiles.filter(
          (file) => pick(params.viteInputs?.entryFolders?.[file]) === folder,
        )
      : params.entryFiles;
    const storiesFiles = multi
      ? params.storiesFiles.filter(
          (file) => pick(storybookFolder(params, file)) === folder,
        )
      : params.storiesFiles;
    const roots = [...entryFiles, ...storiesFiles];
    const entry = await entryModule(
      { ...params, entryFiles, storiesFiles },
      multi ? folderProbe(folder!, probe) : probe,
      multi
        ? graphRenderers(
            params,
            roots,
            (storybook) => pick(storybook) === folder,
          )
        : undefined,
    );
    graphs.push({ folder, entry, roots });
  }
  return { graphs, probe };
}
