import type { UserConfig } from "vite";

/** The folders and the loaders of one call of the optional file. */
export interface MoklyViteLoaders {
  /**
   * The absolute path of the Storybook folder of the setup in the source root
   * of the side, or undefined for an app setup.
   */
  storybookFolder: string | undefined;
  /**
   * The absolute path of the setup folder in the source root of the side: the
   * parent of the Storybook folder, or the base folder of the part for an app
   * setup. `app()` loads the Vite config of this folder.
   */
  setupFolder: string;
  app(): Promise<UserConfig>;
  storybook(): Promise<UserConfig>;
}

export type MoklyViteSetup = (
  loaders: MoklyViteLoaders,
) => UserConfig | Promise<UserConfig>;

export function defineMoklyVite(setup: MoklyViteSetup): MoklyViteSetup {
  return setup;
}
