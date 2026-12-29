import { DeclaringPathIndex } from "./registry-paths.js";
import type { DeclaringExports } from "./registry-paths.js";
import type { InstalledExports } from "./story-installed-exports.js";

/** The declaring paths of one graph, for the modules of each kind. */
export interface StoryIndexes {
  /** The modules that Vite compiled. */
  compiled: DeclaringPathIndex;
  /** The installed modules that Node loaded. */
  installed: DeclaringPathIndex;
  /** The installed modules that the graph imports and that export a component. */
  loaders: (component: object) => Iterable<string>;
}

export function storyIndexes(
  modules: ReadonlyMap<string, DeclaringExports>,
  installed: InstalledExports | undefined,
): StoryIndexes {
  return {
    compiled: new DeclaringPathIndex(modules),
    installed: new DeclaringPathIndex(installed?.declaring ?? new Map()),
    loaders: (component) => installed?.modules(component) ?? [],
  };
}
