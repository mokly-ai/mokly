import type { ConfigPaths } from "../../api/types";
import {
  blurSuggestedValue,
  createSuggestedValue,
  editSuggestedValue,
  editedSuggestedValue,
  focusSuggestedValue,
  shownSuggestedValue,
  updateAutomaticValue,
} from "../../data/suggested-value";
import type { SuggestedValue } from "../../data/suggested-value";
import type { Resource } from "../../data/use-resource";

/** What the field holds when the chosen repository names no configuration. */
export const defaultConfigPath = "mokly.config.json";

/** How the config path field got its saved value. */
export type ConfigPathMode = "automatic" | "picked" | "manual";

/**
 * The Config path field of the repository step and what fills it. A fill is
 * the chosen repository's first detected path, or a found path the reader
 * pressed. An edit is what the reader typed. The field follows the focus rule
 * of the slug fields: a fill that lands while the reader is in the field waits
 * until focus leaves it, and a fill never replaces what the reader typed.
 */
export interface ConfigPathState {
  /** What the field shows, and what the reader typed or focused over. */
  field: SuggestedValue;
  /** The chosen repository, the only one whose result may fill the field. */
  repositoryId: string;
  picked: boolean;
  /**
   * The chosen repository's detected paths once its read has settled. A
   * failed read settles with none.
   */
  found?: readonly string[];
}

/** Start with the default or restore the draft for the chosen repository. */
export function initialConfigPath(
  repositoryId = "",
  draft?: { configPath: string; configPathMode?: ConfigPathMode },
): ConfigPathState {
  const value = draft?.configPath ?? defaultConfigPath;
  // Older drafts saved the default as soon as the form opened.
  const legacyMode = value === defaultConfigPath ? "automatic" : "manual";
  const mode = draft?.configPathMode ?? legacyMode;
  const field = createSuggestedValue(value);
  return {
    field: mode === "manual" ? editSuggestedValue(field, value) : field,
    repositoryId,
    picked: mode === "picked",
  };
}

/** What the field shows. */
export function configPathValue(state: ConfigPathState): string {
  return shownSuggestedValue(state.field);
}

/** Keep the source when a draft restores the field. */
export function configPathMode(state: ConfigPathState): ConfigPathMode {
  if (editedSuggestedValue(state.field)) return "manual";
  return state.picked ? "picked" : "automatic";
}

/**
 * A repository was chosen. Its read has not answered, so nothing is found and
 * the read runs. A field the reader has not edited goes back to the default at
 * once, so a path detected in the repository left behind is never sent for
 * this one.
 */
export function chooseConfigRepository(
  state: ConfigPathState,
  repositoryId: string,
): ConfigPathState {
  if (repositoryId === state.repositoryId) return state;
  return {
    field: updateAutomaticValue(state.field, defaultConfigPath),
    repositoryId,
    picked: false,
  };
}

/**
 * The read of one repository settled with `paths`. Only the first answer for
 * the chosen repository counts: an answer for a repository the reader has
 * since left, or a second answer for this one, changes nothing. The first
 * path, or the default when there is none, fills a field the reader has not
 * edited; while the reader is in the field, it waits for the blur.
 */
export function settleConfigPaths(
  state: ConfigPathState,
  repositoryId: string,
  paths: readonly string[],
): ConfigPathState {
  if (repositoryId !== state.repositoryId || state.found !== undefined)
    return state;
  return {
    ...state,
    found: paths,
    field: state.picked
      ? state.field
      : updateAutomaticValue(state.field, paths[0] ?? defaultConfigPath),
  };
}

/** The reader typed `value`, which no later result replaces. */
export function editConfigPath(
  state: ConfigPathState,
  value: string,
): ConfigPathState {
  return {
    ...state,
    field: editSuggestedValue(state.field, value),
    picked: false,
  };
}

/** The reader entered the field, which showed `shown`. */
export function focusConfigPath(
  state: ConfigPathState,
  shown: string,
): ConfigPathState {
  return { ...state, field: focusSuggestedValue(state.field, shown) };
}

/** The reader left the field: a fill that waited lands unless they typed. */
export function blurConfigPath(state: ConfigPathState): ConfigPathState {
  return { ...state, field: blurSuggestedValue(state.field) };
}

/**
 * The reader pressed one found path. A press on the path the field holds
 * changes nothing. Another path is a fill, not an edit, so the next
 * repository the reader chooses fills the field again.
 */
export function pickConfigPath(
  state: ConfigPathState,
  path: string,
): ConfigPathState {
  if (path === selectedConfigPath(state)) return state;
  return { ...state, field: createSuggestedValue(path), picked: true };
}

/**
 * The found paths that the row under the field offers: with two or more,
 * every one in the order of the result. One path offers nothing, because the
 * field already holds it or the reader chose to replace it.
 */
export function foundConfigPaths(state: ConfigPathState): readonly string[] {
  const found = state.found ?? [];
  return found.length < 2 ? [] : found;
}

/** The found path that the field holds, which the row shows as selected. */
export function selectedConfigPath(state: ConfigPathState): string | undefined {
  const held = configPathValue(state).trim();
  return state.found?.find((path) => path === held);
}

/**
 * The path that the field's text names. Text that is exactly one of the
 * found paths names that path, so a path whose name starts or ends with a
 * space keeps the space. Other text names itself without its outer spaces.
 */
export function heldConfigPath(text: string, found: readonly string[]): string {
  return found.includes(text) ? text : text.trim();
}

/** Whether the chosen repository's read runs, so nothing may be sent yet. */
export function readingConfigPaths(state: ConfigPathState): boolean {
  return state.repositoryId !== "" && state.found === undefined;
}

/**
 * The paths one read settled with, or nothing while it runs. A failed read
 * settles with none and says nothing, because the field's default still
 * serves: the repository may get its configuration later.
 */
export function detectedConfigPaths(
  read: Resource<ConfigPaths>,
): readonly string[] | undefined {
  if (read.status === "loading") return undefined;
  return read.status === "error" ? [] : read.value.paths;
}
