/** Replace the core dotenv values before the framework, addons, and main run. */
export function env(
  core: Record<string, unknown>,
  { moklyStorybookEnv }: { moklyStorybookEnv: Record<string, string> },
) {
  return {
    ...Object.fromEntries(
      Object.entries(core).filter(([name]) => !name.startsWith("STORYBOOK_")),
    ),
    ...moklyStorybookEnv,
  };
}
