import type { UserConfig } from "vite";

export interface MoklyViteLoaders {
  storybookFolder: string | undefined;
  app(): Promise<UserConfig>;
  storybook(): Promise<UserConfig>;
}

export type MoklyViteSetup = (
  loaders: MoklyViteLoaders,
) => UserConfig | Promise<UserConfig>;

export function defineMoklyVite(setup: MoklyViteSetup): MoklyViteSetup {
  return setup;
}
