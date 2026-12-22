import type { ConfigPaths } from "../../api/types";
import {
  createSuggestedValue,
  editSuggestedValue,
  editedSuggestedValue,
  shownSuggestedValue,
  updateAutomaticValue,
} from "../../data/suggested-value";
import type { SuggestedValue } from "../../data/suggested-value";
import type { Resource } from "../../data/use-resource";

/** What the custom field holds when the reader has nothing better to send. */
export const defaultConfigPath = "mokly.config.json";

/**
 * The select's value for Custom path. Every found path ends in `.json`, so no
 * found path can take this value.
 */
export const customConfigPath = "custom";

/**
 * How the config path got its saved value: the first found path, a found path
 * the reader chose, or Custom path and its field.
 */
export type ConfigPathMode = "automatic" | "picked" | "manual";

/**
 * The Config path select of the repository step and the Custom path field
 * beneath it. The select lists the chosen repository's detected paths, then
 * Custom path. Untouched, it holds the first detected path, or Custom path
 * when the read found none. The field starts from the path the select held,
 * or from the default name, and what the reader types in it stays theirs.
 */
export interface ConfigPathState {
  /** The chosen repository, the only one whose result may fill the select. */
  repositoryId: string;
  mode: ConfigPathMode;
  /** The found path the reader chose, while `mode` is `picked`. */
  picked?: string;
  /** The Custom path field: what it starts from, and what the reader typed. */
  custom: SuggestedValue;
  /**
   * The chosen repository's detected paths once its read has settled. A
   * failed read settles with none.
   */
  found?: readonly string[];
}

/** Start with nothing found, or restore the draft for the chosen repository. */
export function initialConfigPath(
  repositoryId = "",
  draft?: { configPath: string; configPathMode?: ConfigPathMode },
): ConfigPathState {
  const value = draft?.configPath ?? defaultConfigPath;
  // Older drafts saved the default as soon as the form opened.
  const legacyMode = value === defaultConfigPath ? "automatic" : "manual";
  const mode = draft?.configPathMode ?? legacyMode;
  const custom = createSuggestedValue(defaultConfigPath);
  if (mode === "picked") return { repositoryId, mode, picked: value, custom };
  return {
    repositoryId,
    mode,
    custom: mode === "manual" ? editSuggestedValue(custom, value) : custom,
  };
}

/**
 * What the select holds: a found path or `customConfigPath`. While the read
 * runs, an untouched select holds nothing, because its choice is not known.
 */
export function configPathChoice(state: ConfigPathState): string | undefined {
  if (state.mode === "manual") return customConfigPath;
  if (state.mode === "picked") return state.picked;
  if (readingConfigPaths(state)) return undefined;
  return state.found?.[0] ?? customConfigPath;
}

/** What the Custom path field shows. */
export function customConfigPathValue(state: ConfigPathState): string {
  return shownSuggestedValue(state.custom);
}

/** The path to send: the path the select holds, or the custom field's. */
export function configPathValue(state: ConfigPathState): string {
  const choice = configPathChoice(state);
  if (choice === undefined) return defaultConfigPath;
  return choice === customConfigPath ? customConfigPathValue(state) : choice;
}

/**
 * Keep the source when a draft restores the select. A typed path that the
 * select holds through Custom path is the reader's own, also when no path
 * was found, so a reload keeps it.
 */
export function configPathMode(state: ConfigPathState): ConfigPathMode {
  const typed =
    configPathChoice(state) === customConfigPath &&
    editedSuggestedValue(state.custom);
  return typed ? "manual" : state.mode;
}

/**
 * A repository was chosen. Its read has not answered, so nothing is found and
 * the read runs. A found path the reader chose goes, because it belongs to
 * the repository left behind. A chosen Custom path stays with its field. An
 * untouched field starts again from the default name, so a path from the
 * repository left behind is never offered for this one.
 */
export function chooseConfigRepository(
  state: ConfigPathState,
  repositoryId: string,
): ConfigPathState {
  if (repositoryId === state.repositoryId) return state;
  return {
    repositoryId,
    mode: state.mode === "manual" ? "manual" : "automatic",
    custom: editedSuggestedValue(state.custom)
      ? state.custom
      : createSuggestedValue(defaultConfigPath),
  };
}

/**
 * The read of one repository settled with `paths`. Only the first answer for
 * the chosen repository counts: an answer for a repository the reader has
 * since left, or a second answer for this one, changes nothing. A restored
 * path that the read did not find moves to the custom field, so it is kept.
 */
export function settleConfigPaths(
  state: ConfigPathState,
  repositoryId: string,
  paths: readonly string[],
): ConfigPathState {
  if (repositoryId !== state.repositoryId || state.found !== undefined)
    return state;
  const settled = { ...state, found: paths };
  if (state.mode !== "picked" || paths.includes(state.picked ?? ""))
    return settled;
  return chooseCustom(settled, state.picked ?? defaultConfigPath);
}

/**
 * The reader chose `choice` in the select: a found path, or Custom path,
 * whose field starts from the path the select held unless the reader typed in
 * it before.
 */
export function chooseConfigPath(
  state: ConfigPathState,
  choice: string,
): ConfigPathState {
  if (choice === configPathChoice(state)) return state;
  if (choice === customConfigPath)
    return chooseCustom(state, configPathValue(state));
  return { ...state, mode: "picked", picked: choice };
}

/** Choose Custom path, its field starting from `start`. */
function chooseCustom(state: ConfigPathState, start: string): ConfigPathState {
  return {
    repositoryId: state.repositoryId,
    found: state.found,
    mode: "manual",
    custom: editedSuggestedValue(state.custom)
      ? state.custom
      : updateAutomaticValue(state.custom, start),
  };
}

/** The reader typed `value` in the Custom path field. */
export function editConfigPath(
  state: ConfigPathState,
  value: string,
): ConfigPathState {
  return {
    repositoryId: state.repositoryId,
    found: state.found,
    mode: "manual",
    custom: editSuggestedValue(state.custom, value),
  };
}

/** The found paths that the select lists before Custom path. */
export function foundConfigPaths(state: ConfigPathState): readonly string[] {
  return state.found ?? [];
}

/**
 * The path that the select names, exactly as found, so a path whose name
 * starts or ends with a space keeps the space, or the Custom path field's
 * text without its outer spaces.
 */
export function heldConfigPath(state: ConfigPathState): string {
  const value = configPathValue(state);
  return configPathChoice(state) === customConfigPath ? value.trim() : value;
}

/**
 * The select of a repository whose paths are already known, as the local
 * add's configuration step has them: untouched, it holds the first path.
 */
export function knownConfigPaths(
  repositoryId: string,
  paths: readonly string[],
): ConfigPathState {
  return settleConfigPaths(
    initialConfigPath(repositoryId),
    repositoryId,
    paths,
  );
}

/**
 * The select over a new list of found paths, still holding the path that it
 * held: that path when the list has it, else Custom path with the path typed
 * in its field. A chosen Custom path keeps its field.
 */
export function refoundConfigPaths(
  state: ConfigPathState,
  paths: readonly string[],
): ConfigPathState {
  const settled = { ...state, found: paths };
  if (configPathChoice(state) === customConfigPath) return settled;
  const held = configPathValue(state);
  return paths.includes(held)
    ? { ...settled, mode: "picked", picked: held }
    : editConfigPath(settled, held);
}

/** Whether the chosen repository's read runs, so nothing may be sent yet. */
export function readingConfigPaths(state: ConfigPathState): boolean {
  return state.repositoryId !== "" && state.found === undefined;
}

/**
 * The paths one read settled with, or nothing while it runs. A failed read
 * settles with none and says nothing, because Custom path still serves: the
 * repository may get its configuration later.
 */
export function detectedConfigPaths(
  read: Resource<ConfigPaths>,
): readonly string[] | undefined {
  if (read.status === "loading") return undefined;
  return read.status === "error" ? [] : read.value.paths;
}
