import type { ModuleForm } from "./module-edits.js";
import type { ModulePaths } from "./module-paths.js";
import { transformSpreadKeys } from "./spread-key-transform.js";
import type { EditedModule } from "./story-body-edits.js";
import { transformStoryBodies } from "./story-body-transform.js";
import { viteFile } from "./vite-urls.js";

function transformedFile(paths: ModulePaths, file: string): boolean {
  return (
    /\.(?:[cm]?[jt]s|[jt]sx)$/u.test(file) &&
    !/\.d\.[cm]?ts$/u.test(file) &&
    paths.repositoryOwned(file)
  );
}

/** Edit a module before its compiler reads it. */
export function transformSource(
  source: string,
  form: ModuleForm,
  storyUses: boolean,
): EditedModule | undefined {
  return storyUses
    ? transformStoryBodies(source, form)
    : transformSpreadKeys(source, form);
}

/** Edit a repository module before esbuild compiles it. */
export function transformEsbuildSource(
  bytes: Uint8Array,
  file: string,
  loader: string,
  paths: ModulePaths,
  storyUses: boolean,
): EditedModule | undefined {
  const jsx = loader === "jsx" || loader === "tsx";
  if (!jsx && !(storyUses && (loader === "js" || loader === "ts"))) return;
  if (!transformedFile(paths, file)) return;
  const typescript = loader.startsWith("ts");
  return transformSource(
    Buffer.from(bytes).toString("utf8"),
    { file, siteName: file, kind: "source", typescript, jsx },
    storyUses,
  );
}

/** The form of a repository module, also of a query variant, that the Vite plugins compile. */
export function viteModuleForm(
  id: string,
  paths: ModulePaths,
): ModuleForm | undefined {
  const file = viteFile(id);
  if (!file || !transformedFile(paths, file)) return;
  const typescript = /\.[cm]?tsx?$/u.test(file);
  const jsx = !/\.[cm]?ts$/u.test(file);
  return { file, siteName: id, kind: "esm", typescript, jsx };
}
