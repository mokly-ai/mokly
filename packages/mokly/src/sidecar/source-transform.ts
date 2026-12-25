import type { ModuleForm } from "./module-edits.js";
import type { ModulePaths } from "./module-paths.js";
import { transformSpreadKeys } from "./spread-key-transform.js";
import type { EditedModule } from "./story-body-edits.js";
import { transformStoryBodies } from "./story-body-transform.js";

function transformedFile(paths: ModulePaths, file: string): boolean {
  return (
    /\.(?:[cm]?[jt]s|[jt]sx)$/u.test(file) &&
    !/\.d\.[cm]?ts$/u.test(file) &&
    paths.repositoryOwned(file)
  );
}

function transform(
  source: string,
  file: string,
  form: ModuleForm,
  storyUses: boolean,
): EditedModule | undefined {
  return storyUses
    ? transformStoryBodies(source, file, form)
    : transformSpreadKeys(source, file, form);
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
  return transform(
    Buffer.from(bytes).toString("utf8"),
    file,
    { kind: "source", typescript, jsx },
    storyUses,
  );
}

/** Edit a repository module before the Vite plugins compile it. */
export function transformViteSource(
  source: string,
  file: string,
  paths: ModulePaths,
  storyUses: boolean,
): EditedModule | undefined {
  if (!transformedFile(paths, file)) return;
  const form: ModuleForm = {
    kind: "esm",
    typescript: /\.[cm]?tsx?$/u.test(file),
    jsx: !/\.[cm]?ts$/u.test(file),
  };
  return transform(source, file, form, storyUses);
}
