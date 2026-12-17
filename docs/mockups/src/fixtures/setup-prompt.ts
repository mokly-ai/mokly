/**
 * The setup prompt that the drawings show: a copy of the one `text` fence of
 * the package guide `start/set-up-with-an-agent.md`, which owns the prompt.
 * The site home and the finished project read that fence when they build;
 * the drawings keep this copy, so a change of the guide's prompt changes this
 * fixture too.
 */
export const setupPrompt = `Set up Mokly in this repository. Docs: https://mokly.ai/docs/start/set-up-with-an-agent.md
1. Run \`npx @mokly/mokly init\`.
2. Read the Mokly skill that it installs, and follow it for every step.
3. Install the dependencies with the package manager that init names.
4. Write mockups of the three most important screens of this app, with the app's own components.
5. Run the \`mokly:check\` script with that package manager. Fix every error until it passes.
6. Give me the command that runs the \`mokly\` script with that package manager, so I can open the catalogue.`;

/** The command of the prompt, which holds no option. */
const initCommand = "npx @mokly/mokly init";

/** The config path that `init` writes when the command names none. */
const defaultConfig = "mokly.config.json";

/**
 * The prompt for a project's config path: the guide's prompt when the path is
 * the default, otherwise its command with `--config` and the path. The drawn
 * paths need no shell quotes.
 */
export function projectSetupPrompt(configPath: string): string {
  if (configPath === defaultConfig) return setupPrompt;
  return setupPrompt.replace(
    initCommand,
    `${initCommand} --config ${configPath}`,
  );
}
