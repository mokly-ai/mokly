import { defaultConfigPath } from "./config-path";

/**
 * The command of the setup prompt, which the package guide writes once and
 * with no option, so that the finished project can add its config path to it.
 */
const initCommand = "npx @mokly/mokly init";

/**
 * The setup prompt of the package guide `start/set-up-with-an-agent.md`, as
 * `docs/protocol/mokly-guides.md#setup-prompt` defines it: the text on each
 * side of its one `npx @mokly/mokly init`. Held in two parts, a project's
 * config path joins that command and no other text of the prompt.
 */
export interface SetupPrompt {
  /** The prompt up to its `npx @mokly/mokly init`. */
  readonly beforeInit: string;
  /** The prompt after its `npx @mokly/mokly init`. */
  readonly afterInit: string;
}

/**
 * The characters a word of a POSIX shell may hold without quotes: none of
 * them is a space, a quote, an expansion, a glob, a redirection, a comment
 * or a separator anywhere in a word.
 */
const plainWord = /^[A-Za-z0-9_@%+=:,./-]+$/;

/**
 * One word for a POSIX shell: the text as it is when it needs no quotes,
 * otherwise the text in single quotes, where each single quote of its own
 * closes the quotes, follows escaped, and opens them again.
 */
function shellWord(text: string): string {
  if (plainWord.test(text)) return text;
  return "'" + text.replaceAll("'", "'\\''") + "'";
}

/**
 * The repository-relative config path as the separate value of `--config`.
 * The CLI reads a separate value that starts with a hyphen as an option, so
 * such a path names the same file from `./`, as `mokly init` writes it in the
 * scripts that it adds.
 */
function configValue(path: string): string {
  return path.startsWith("-") ? "./" + path : path;
}

/**
 * The setup prompt for one project: the guide's prompt when the project's
 * config is `mokly.config.json`, otherwise the prompt whose command reads
 * `npx @mokly/mokly init --config` and the path, quoted for a POSIX shell
 * when it needs quotes, as
 * `docs/protocol/cloud/product-accounts-and-roles.md` says.
 */
export function projectSetupPrompt(
  prompt: SetupPrompt,
  configPath: string,
): string {
  const option =
    configPath === defaultConfigPath
      ? ""
      : " --config " + shellWord(configValue(configPath));
  return prompt.beforeInit + initCommand + option + prompt.afterInit;
}
