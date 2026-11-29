/** Replace the Storybook common preset's dotenv values. */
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
