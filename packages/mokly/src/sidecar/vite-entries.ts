import type { BundleParams } from "../generated/sidecar/BundleParams.js";

import { entryModule } from "./bundle-entry.js";
import { firstRenderer } from "./part-renderers.js";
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
 * Each graph runs the renderer of the first part that names one, except a
 * graph without entry modules among several graphs.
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
    const renderer =
      multi && entryFiles.length === 0 ? undefined : firstRenderer(params);
    const entry = await entryModule(
      { ...params, entryFiles, storiesFiles },
      multi ? folderProbe(folder!, probe) : probe,
      { file: renderer, deferred: multi },
    );
    graphs.push({
      folder,
      entry,
      roots: [...entryFiles, ...storiesFiles],
    });
  }
  return { graphs, probe };
}
